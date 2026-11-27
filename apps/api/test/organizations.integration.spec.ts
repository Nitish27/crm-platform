import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { OrganizationsModule } from '../src/organizations/organizations.module.js';
import { OrganizationsService } from '../src/organizations/organizations.service.js';
import { OrganizationsRepository } from '../src/organizations/organizations.repository.js';
import type { SessionContext } from '../src/auth/session.service.js';
import { APP_CONFIG, parseEnvironment } from '../src/config/environment.js';
import { configureApp } from '../src/common/configure-app.js';
import { DatabaseService } from '../src/infrastructure/database.service.js';
import { MailService } from '../src/mail/mail.service.js';
import { hashPassword } from '../src/auth/password.js';
import {
  organizationCreatedSchema,
  organizationDirectorySchema,
} from '@crm/contracts';

let safe = false;
try {
  const url = new URL(process.env.DATABASE_URL ?? '');
  safe =
    ['postgres:', 'postgresql:'].includes(url.protocol) &&
    decodeURIComponent(url.pathname).endsWith('_test');
} catch {
  /* Reject before constructing clients/hooks. */
}
if (!safe) throw new Error('A dedicated test database is required');

describe('membership-scoped organization HTTP boundary', () => {
  let app: INestApplication;
  let db: DatabaseService['client'];
  const run = randomUUID();
  const emails = [
    `tenant-a-${run}@example.test`,
    `tenant-b-${run}@example.test`,
  ];
  const organizationIds: string[] = [];
  const password = 'a long workspace test passphrase';
  const config = parseEnvironment({
    ...process.env,
    NODE_ENV: 'test',
    AUTH_RATE_NAMESPACE: `crm:tenant-test:${run}`,
  });
  type Agent = ReturnType<typeof request.agent>;
  const agents = new Map<number, Agent>();
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [OrganizationsModule],
    })
      .overrideProvider(APP_CONFIG)
      .useValue(config)
      .overrideProvider(MailService)
      .useFactory({
        factory: (database: DatabaseService) => {
          const mail = new MailService(config, database);
          mail.onModuleInit = () => {};
          return mail;
        },
        inject: [DatabaseService],
      })
      .compile();
    app = module.createNestApplication();
    configureApp(app, config);
    await app.init();
    db = app.get(DatabaseService).client;
    const passwordHash = await hashPassword(password);
    await db.user.createMany({
      data: emails.map((email) => ({
        email,
        name: 'Workspace tester',
        passwordHash,
        emailVerifiedAt: new Date(),
      })),
    });
  });
  afterAll(async () => {
    if (db) {
      await db.organizationMembership.deleteMany({
        where: { organizationId: { in: organizationIds } },
      });
      await db.organization.deleteMany({
        where: { id: { in: organizationIds } },
      });
      await db.user.deleteMany({ where: { email: { in: emails } } });
    }
    await app?.close();
  });
  async function signed(
    agent: Agent,
    path: string,
    body: object,
    method: 'post' | 'put' = 'post',
  ) {
    const seed = await agent.get('/api/v1/auth/session').expect(200);
    return agent[method](`/api/v1/${path}`)
      .set('Origin', config.WEB_ORIGIN)
      .set('X-CSRF-Token', seed.body.csrfToken)
      .send(body);
  }
  async function login(index = 0, fresh = false): Promise<Agent> {
    if (!fresh && agents.has(index)) return agents.get(index)!;
    const agent = request.agent(app.getHttpServer());
    expect(
      (await signed(agent, 'auth/login', { email: emails[index], password }))
        .status,
    ).toBe(200);
    if (!fresh) agents.set(index, agent);
    return agent;
  }
  async function create(agent: Agent, label: string) {
    const input = {
      name: `${label} workspace`,
      slug: `${label}-${run}`,
      timeZone: 'Asia/Kolkata',
      requestKey: randomUUID(),
    };
    const response = await signed(agent, 'organizations', input);
    expect(response.status).toBe(201);
    const organization = organizationCreatedSchema.parse(
      response.body,
    ).organization;
    organizationIds.push(organization.id);
    return { organization, input };
  }
  it('creates the organization, owner, settings and session selection atomically', async () => {
    const agent = await login();
    const empty = await agent.get('/api/v1/organizations').expect(200);
    expect(organizationDirectorySchema.parse(empty.body).total).toBe(0);
    const { organization } = await create(agent, 'first');
    expect(organization.membership.role.key).toBe('OWNER');
    expect(
      await db.role.count({ where: { organizationId: organization.id } }),
    ).toBe(5);
    expect(
      await db.rolePermission.count({
        where: { organizationId: organization.id, role: { key: 'OWNER' } },
      }),
    ).toBe(11);
    const detail = await agent
      .get(`/api/v1/organizations/${organization.id}`)
      .expect(200);
    expect(detail.body.memberCount).toBe(1);
    expect(detail.body.timeZone).toBe('Asia/Kolkata');
    const directory = organizationDirectorySchema.parse(
      (await agent.get('/api/v1/organizations').expect(200)).body,
    );
    expect(directory.activeOrganization?.id).toBe(organization.id);
    expect(
      await db.organizationMembership.count({
        where: { organizationId: organization.id },
      }),
    ).toBe(1);
    expect(
      await db.organizationSetting.count({
        where: { organizationId: organization.id },
      }),
    ).toBe(1);
  });
  it('requires verified authentication and exact-Origin/session CSRF on the new prefix', async () => {
    await request(app.getHttpServer()).get('/api/v1/organizations').expect(401);
    const agent = await login();
    const body = {
      name: 'Blocked',
      slug: `blocked-${run}`,
      requestKey: randomUUID(),
    };
    await agent
      .post('/api/v1/organizations')
      .set('Origin', config.WEB_ORIGIN)
      .send(body)
      .expect(403);
    const seed = await agent.get('/api/v1/auth/session');
    await agent
      .post('/api/v1/organizations')
      .set('Origin', 'https://foreign.example')
      .set('X-CSRF-Token', seed.body.csrfToken)
      .send(body)
      .expect(403);
    await agent
      .put('/api/v1/organizations/active')
      .send({ organizationId: organizationIds[0] })
      .expect(403);
    expect(await db.organization.count({ where: { slug: body.slug } })).toBe(0);
  });
  it('replays concurrent requests exactly once and rejects a changed payload', async () => {
    const agent = await login();
    const input = {
      name: 'Retry safe',
      slug: `retry-${run}`,
      requestKey: randomUUID(),
    };
    const responses = await Promise.all([
      signed(agent, 'organizations', input),
      signed(agent, 'organizations', input),
    ]);
    expect(responses.map((response) => response.status)).toEqual([201, 201]);
    const id = responses[0]!.body.organization.id as string;
    organizationIds.push(id);
    expect(responses[1]!.body).toEqual(responses[0]!.body);
    const changed = await signed(agent, 'organizations', {
      ...input,
      name: 'Changed',
    });
    expect(changed.status).toBe(409);
    expect(changed.body.code).toBe('REQUEST_CONFLICT');
    expect(await db.organization.count({ where: { slug: input.slug } })).toBe(
      1,
    );
    expect(
      await db.organizationMembership.count({ where: { organizationId: id } }),
    ).toBe(1);
  });
  it('does not leak ownership on slug collisions or accept role and account injection', async () => {
    const first = await login();
    const second = await login(1);
    const { input } = await create(first, 'collision');
    const conflict = await signed(second, 'organizations', {
      ...input,
      requestKey: randomUUID(),
    });
    expect(conflict.status).toBe(409);
    expect(conflict.body.code).toBe('SLUG_UNAVAILABLE');
    expect(JSON.stringify(conflict.body)).not.toContain(emails[0]);
    const injected = await signed(second, 'organizations', {
      ...input,
      slug: `injected-${run}`,
      userId: randomUUID(),
      role: 'OWNER',
    });
    expect(injected.status).toBe(400);
    expect(
      await db.organization.count({ where: { slug: `injected-${run}` } }),
    ).toBe(0);
  });
  it('returns identical safe failures for a foreign or missing workspace and ignores forged tenant headers', async () => {
    const owner = await login();
    const foreign = await login(1);
    const { organization } = await create(owner, 'private');
    const denied = await foreign
      .get(`/api/v1/organizations/${organization.id}`)
      .set('X-Organization-Id', organization.id)
      .expect(404);
    const missing = await foreign
      .get(`/api/v1/organizations/${randomUUID()}`)
      .expect(404);
    expect(denied.body.detail).toBe(missing.body.detail);
    expect(denied.body.title).toBe(missing.body.title);
    expect(
      (
        await signed(
          foreign,
          'organizations/active',
          { organizationId: organization.id },
          'put',
        )
      ).status,
    ).toBe(404);
    const listing = await foreign
      .get('/api/v1/organizations')
      .set('X-Organization-Id', organization.id)
      .expect(200);
    expect(listing.body.organizations).toEqual([]);
    expect(listing.headers['cache-control']).toBe('no-store');
    expect(listing.headers.vary).toContain('Cookie');
  });
  it('switches only the current session and preserves explicitly addressed request scope', async () => {
    const agent = await login();
    const { organization: first } = await create(agent, 'switch-a');
    const otherSession = await login(0, true);
    const prior = (await otherSession.get('/api/v1/organizations')).body
      .activeOrganization.id;
    const { organization: second } = await create(agent, 'switch-b');
    expect(
      (await agent.get('/api/v1/organizations/current').expect(200)).body.id,
    ).toBe(second.id);
    expect(
      (await agent.get(`/api/v1/organizations/${first.id}`).expect(200)).body
        .id,
    ).toBe(first.id);
    expect(
      (await otherSession.get('/api/v1/organizations')).body.activeOrganization
        .id,
    ).toBe(prior);
    expect(
      (
        await signed(
          agent,
          'organizations/active',
          { organizationId: first.id },
          'put',
        )
      ).status,
    ).toBe(200);
    expect((await agent.get('/api/v1/organizations/current')).body.id).toBe(
      first.id,
    );
  });
  it('scopes and bounds directory pages, validates cursor ownership, and returns active context outside a search', async () => {
    const agent = await login();
    const foreign = await login(1);
    const first = organizationDirectorySchema.parse(
      (await agent.get('/api/v1/organizations?limit=1').expect(200)).body,
    );
    expect(first.organizations).toHaveLength(1);
    expect(first.nextCursor).not.toBeNull();
    const second = organizationDirectorySchema.parse(
      (
        await agent
          .get(`/api/v1/organizations?limit=1&cursor=${first.nextCursor}`)
          .expect(200)
      ).body,
    );
    expect(second.organizations[0]!.id).not.toBe(first.organizations[0]!.id);
    await foreign
      .get(`/api/v1/organizations?cursor=${first.nextCursor}`)
      .expect(400);
    const search = (
      await agent
        .get('/api/v1/organizations?q=does-not-match-any-workspace')
        .expect(200)
    ).body;
    expect(search.organizations).toEqual([]);
    expect(search.activeOrganization).not.toBeNull();
    await agent
      .get(
        `/api/v1/organizations?q=does-not-match-any-workspace&cursor=${first.nextCursor}`,
      )
      .expect(400);
    await agent.get('/api/v1/organizations?limit=10000').expect(400);
    await agent
      .get(`/api/v1/organizations?organizationId=${organizationIds[0]}`)
      .expect(400);
  });
  it('drops lost membership from selection and denies reads, switches and creation replays', async () => {
    const agent = await login(1);
    const { organization, input } = await create(agent, 'removed');
    await db.organizationMembership.deleteMany({
      where: { organizationId: organization.id },
    });
    await agent.get(`/api/v1/organizations/${organization.id}`).expect(404);
    expect(
      (await agent.get('/api/v1/organizations').expect(200)).body
        .activeOrganization,
    ).toBeNull();
    expect(
      (
        await signed(
          agent,
          'organizations/active',
          { organizationId: organization.id },
          'put',
        )
      ).status,
    ).toBe(404);
    expect((await signed(agent, 'organizations', input)).status).toBe(404);
    expect(
      await db.organizationMembership.count({
        where: { organizationId: organization.id },
      }),
    ).toBe(0);
    expect((await agent.get('/api/v1/organizations/current')).body.code).toBe(
      'WORKSPACE_REQUIRED',
    );
  });
  it('does not extend idle time during passive directory polling', async () => {
    const agent = await login();
    const seed = await agent.get('/api/v1/auth/session');
    const id = seed.body.session.id as string;
    const before = new Date(Date.now() - 10 * 60_000);
    await db.session.update({ where: { id }, data: { lastSeenAt: before } });
    await agent.get('/api/v1/organizations').expect(200);
    expect(
      (await db.session.findUniqueOrThrow({ where: { id } })).lastSeenAt,
    ).toEqual(before);
    await agent.get(`/api/v1/organizations/${organizationIds[0]}`).expect(200);
    expect(
      (
        await db.session.findUniqueOrThrow({ where: { id } })
      ).lastSeenAt.getTime(),
    ).toBeGreaterThan(before.getTime());
  });
  it('rechecks session revocation inside mutation transactions before creating data', async () => {
    const agent = await login(0, true);
    const seed = (await agent.get('/api/v1/auth/session')).body;
    const row = await db.session.findUniqueOrThrow({
      where: { id: seed.session.id as string },
    });
    const context: SessionContext = {
      id: row.id,
      userId: row.userId,
      activeOrganizationId: row.activeOrganizationId,
      user: seed.user,
      expiresAt: row.expiresAt,
    };
    await db.session.update({
      where: { id: row.id },
      data: { revokedAt: new Date() },
    });
    const slug = `revoked-${run}`;
    await expect(
      app.get(OrganizationsService).create(context, {
        name: 'Revoked',
        slug,
        timeZone: 'UTC',
        requestKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    await expect(
      app.get(OrganizationsService).switch(context, organizationIds[0]!),
    ).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    expect(await db.organization.count({ where: { slug } })).toBe(0);
    await agent.get('/api/v1/organizations').expect(401);
  });
  it('keeps identical request UUIDs independent between accounts', async () => {
    const requestKey = randomUUID();
    const first = await signed(await login(), 'organizations', {
      name: 'Independent A',
      slug: `independent-a-${run}`,
      requestKey,
    });
    const second = await signed(await login(1), 'organizations', {
      name: 'Independent B',
      slug: `independent-b-${run}`,
      requestKey,
    });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const a = organizationCreatedSchema.parse(first.body).organization;
    const b = organizationCreatedSchema.parse(second.body).organization;
    organizationIds.push(a.id, b.id);
    expect(a.id).not.toBe(b.id);
    await (await login()).get(`/api/v1/organizations/${b.id}`).expect(404);
    await (await login(1)).get(`/api/v1/organizations/${a.id}`).expect(404);
  });
  it('rechecks all tenant predicates in the repository after the guard boundary', async () => {
    const owner = await login();
    const { organization } = await create(owner, 'repository');
    const ownerId = (await owner.get('/api/v1/auth/session')).body.user
      .id as string;
    const foreignId = (await (await login(1)).get('/api/v1/auth/session')).body
      .user.id as string;
    const context = {
      organizationId: organization.id,
      membershipId: organization.membership.id,
      userId: ownerId,
    };
    const repository = app.get(OrganizationsRepository);
    await expect(
      repository.view({ ...context, userId: foreignId }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      repository.view({ ...context, organizationId: organizationIds[0]! }),
    ).rejects.toMatchObject({ status: 404 });
    await db.organizationMembership.deleteMany({
      where: {
        id: context.membershipId,
        organizationId: context.organizationId,
      },
    });
    await expect(repository.view(context)).rejects.toMatchObject({
      status: 404,
    });
  });
  it('denies a revoked permission in both HTTP guard and scoped data query', async () => {
    const owner = await login();
    const { organization } = await create(owner, 'revoked-grant');
    const userId = (await owner.get('/api/v1/auth/session')).body.user
      .id as string;
    const role = await db.role.findFirstOrThrow({
      where: { organizationId: organization.id, key: 'OWNER' },
    });
    const permission = await db.permission.findUniqueOrThrow({
      where: { key: 'organization.read' },
    });
    await db.rolePermission.deleteMany({
      where: {
        organizationId: organization.id,
        roleId: role.id,
        permissionId: permission.id,
      },
    });
    try {
      const denied = await owner
        .get(`/api/v1/organizations/${organization.id}`)
        .expect(403);
      expect(denied.body.code).toBe('FORBIDDEN');
      await expect(
        app
          .get(OrganizationsRepository)
          .view({
            organizationId: organization.id,
            membershipId: organization.membership.id,
            userId,
          }),
      ).rejects.toMatchObject({ status: 404 });
    } finally {
      await db.rolePermission.create({
        data: {
          organizationId: organization.id,
          roleId: role.id,
          permissionId: permission.id,
        },
      });
    }
  });
});
