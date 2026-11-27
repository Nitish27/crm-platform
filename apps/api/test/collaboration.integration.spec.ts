import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { CollaborationModule } from '../src/collaboration/collaboration.module.js';
import { MembersService } from '../src/collaboration/members.service.js';
import { InvitationAcceptanceService } from '../src/collaboration/invitation-acceptance.service.js';
import { APP_CONFIG, parseEnvironment } from '../src/config/environment.js';
import { configureApp } from '../src/common/configure-app.js';
import { DatabaseService } from '../src/infrastructure/database.service.js';
import { MailService } from '../src/mail/mail.service.js';
import { hashPassword } from '../src/auth/password.js';
import { hashToken } from '../src/auth/auth-crypto.js';
import { decryptMail } from '../src/mail/mail-crypto.js';
import { workspaceAccessSchema, type RoleKey } from '@crm/contracts';

let safe = false;
try {
  const url = new URL(process.env.DATABASE_URL ?? '');
  safe =
    ['postgres:', 'postgresql:'].includes(url.protocol) &&
    decodeURIComponent(url.pathname).endsWith('_test');
} catch {
  /* Refuse unsafe databases before clients/hooks. */
}
if (!safe) throw new Error('A dedicated test database is required');

describe('workspace permissions and collaboration HTTP boundary', () => {
  let app: INestApplication;
  let db: DatabaseService['client'];
  const run = randomUUID();
  const emails = Array.from(
    { length: 8 },
    (_, index) => `rbac-${run}-${index}@example.test`,
  );
  const organizationIds: string[] = [];
  const users: string[] = [];
  const memberships: string[] = [];
  const roles = new Map<RoleKey, string>();
  let organizationId: string;
  let foreignId: string;
  let foreignMembership: string;
  let foreignRole: string;
  const password = 'a long collaboration test passphrase';
  const config = parseEnvironment({
    ...process.env,
    NODE_ENV: 'test',
    AUTH_RATE_NAMESPACE: `crm:rbac-test:${run}`,
  });
  type Agent = ReturnType<typeof request.agent>;
  const agents = new Map<number, Agent>();
  let passwordHash: string;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [CollaborationModule],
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
    passwordHash = await hashPassword(password);
  });
  beforeEach(async () => {
    agents.clear();
    roles.clear();
    users.length = 0;
    memberships.length = 0;
    organizationIds.length = 0;
    const scenario = randomUUID();
    emails.splice(
      0,
      emails.length,
      ...Array.from(
        { length: 8 },
        (_, index) => `rbac-${scenario}-${index}@example.test`,
      ),
    );
    for (const [index, email] of emails.entries())
      users[index] = (
        await db.user.create({
          data: {
            email,
            name: `Colleague ${index}`,
            passwordHash,
            emailVerifiedAt: new Date(),
          },
        })
      ).id;
    const first = await createOrganization(await login(0), 'primary');
    organizationId = first.id;
    const foreign = await createOrganization(await login(1), 'foreign');
    foreignId = foreign.id;
    foreignMembership = foreign.membership.id;
    foreignRole = (
      await db.role.findFirstOrThrow({
        where: { organizationId: foreignId, key: 'OWNER' },
      })
    ).id;
    const definitions = await db.role.findMany({ where: { organizationId } });
    definitions.forEach((role) => roles.set(role.key, role.id));
    memberships[0] = first.membership.id;
    for (const [index, key] of [
      [2, 'ADMIN'],
      [3, 'MANAGER'],
      [4, 'MEMBER'],
      [5, 'VIEWER'],
    ] as const)
      memberships[index] = (
        await db.organizationMembership.create({
          data: {
            organizationId,
            userId: users[index]!,
            roleId: roles.get(key)!,
          },
        })
      ).id;
  });
  afterEach(async () => {
    if (db) {
      await db.invitation.deleteMany({
        where: { organizationId: { in: organizationIds } },
      });
      await db.organizationMembership.deleteMany({
        where: { organizationId: { in: organizationIds } },
      });
      await db.organization.deleteMany({
        where: { id: { in: organizationIds } },
      });
      await db.user.deleteMany({ where: { email: { in: emails } } });
    }
  });
  afterAll(async () => {
    await app?.close();
  });
  async function signed(
    agent: Agent,
    path: string,
    body: object = {},
    method: 'post' | 'put' | 'patch' | 'delete' = 'post',
  ) {
    const seed = await agent.get('/api/v1/auth/session').expect(200);
    return agent[method](`/api/v1/${path}`)
      .set('Origin', config.WEB_ORIGIN)
      .set('X-CSRF-Token', seed.body.csrfToken)
      .send(body);
  }
  async function login(index: number): Promise<Agent> {
    if (agents.has(index)) return agents.get(index)!;
    const agent = request.agent(app.getHttpServer());
    expect(
      (await signed(agent, 'auth/login', { email: emails[index], password }))
        .status,
    ).toBe(200);
    agents.set(index, agent);
    return agent;
  }
  async function createOrganization(agent: Agent, label: string) {
    const response = await signed(agent, 'organizations', {
      name: `${label} workspace`,
      slug: `${label}-${run}`,
      requestKey: randomUUID(),
    });
    expect(response.status).toBe(201);
    const organization = response.body.organization as {
      id: string;
      membership: { id: string };
    };
    organizationIds.push(organization.id);
    return organization;
  }
  const path = (tail: string, id = organizationId) =>
    `organizations/${id}/${tail}`;
  async function credential(email: string, id = organizationId) {
    const invitation = await db.invitation.findFirstOrThrow({
      where: { organizationId: id, email },
    });
    const job = await db.mailDelivery.findFirstOrThrow({
      where: {
        organizationId: id,
        invitationId: invitation.id,
        payload: { not: null },
      },
      orderBy: { createdAt: 'desc' },
    });
    const payload = decryptMail(config.AUTH_SECRET, job.payload!);
    const token = payload.text.match(/#token=([a-f0-9]{64})/)?.[1];
    if (!token) throw new Error('Expected a local invitation fragment');
    expect(invitation.tokenHash).toBe(hashToken(token));
    expect(job.payload).not.toContain(token);
    return { invitation, job, token, payload };
  }
  it('provides current server permissions and assignable roles, with guarded role reference', async () => {
    const owner = workspaceAccessSchema.parse(
      (await (await login(0)).get(`/api/v1/${path('access')}`).expect(200))
        .body,
    );
    expect(owner.permissions).toHaveLength(11);
    expect(owner.assignableRoles.map((role) => role.key)).toEqual([
      'OWNER',
      'ADMIN',
      'MANAGER',
      'MEMBER',
      'VIEWER',
    ]);
    const viewer = workspaceAccessSchema.parse(
      (await (await login(5)).get(`/api/v1/${path('access')}`).expect(200))
        .body,
    );
    expect(viewer.assignableRoles).toEqual([]);
    expect(viewer.permissions).not.toContain('members.invite');
    await (await login(5)).get(`/api/v1/${path('roles')}`).expect(403);
    expect(
      (await (await login(0)).get(`/api/v1/${path('roles')}`).expect(200)).body
        .roles,
    ).toHaveLength(5);
  });
  it('requires authentication, CSRF and an actual tenant membership for administration', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/${path('members')}`)
      .expect(401);
    await (
      await login(0)
    )
      .patch(`/api/v1/${path(`members/${memberships[4]}`)}`)
      .send({ roleId: roles.get('OWNER') })
      .expect(403);
    await (
      await login(1)
    )
      .get(`/api/v1/${path('members')}`)
      .set('X-Organization-Id', organizationId)
      .expect(404);
    await (await login(1)).get(`/api/v1/${path('roles')}`).expect(404);
  });
  it('denies self-promotion, peer/owner administration and foreign role assignment', async () => {
    expect(
      (
        await signed(
          await login(4),
          path(`members/${memberships[4]}`),
          { roleId: roles.get('OWNER') },
          'patch',
        )
      ).status,
    ).toBe(403);
    for (const target of [memberships[0], memberships[2]])
      expect(
        (
          await signed(
            await login(2),
            path(`members/${target}`),
            { roleId: roles.get('MEMBER') },
            'patch',
          )
        ).status,
      ).toBe(403);
    for (const key of ['OWNER', 'ADMIN'] as const)
      expect(
        (
          await signed(
            await login(2),
            path(`members/${memberships[4]}`),
            { roleId: roles.get(key) },
            'patch',
          )
        ).status,
      ).toBe(403);
    expect(
      (
        await signed(
          await login(0),
          path(`members/${memberships[4]}`),
          { roleId: foreignRole },
          'patch',
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await signed(
          await login(0),
          path(`members/${foreignMembership}`),
          { roleId: roles.get('MEMBER') },
          'patch',
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await signed(
          await login(0),
          path(`members/${memberships[4]}`),
          { roleId: roles.get('OWNER'), organizationId: foreignId },
          'patch',
        )
      ).status,
    ).toBe(400);
  });
  it('allows an admin to update lower roles and returns bounded scoped member pages', async () => {
    expect(
      (
        await signed(
          await login(2),
          path(`members/${memberships[4]}`),
          { roleId: roles.get('VIEWER') },
          'patch',
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await db.organizationMembership.findUniqueOrThrow({
          where: { id: memberships[4]! },
        })
      ).roleId,
    ).toBe(roles.get('VIEWER'));
    expect(
      (
        await signed(
          await login(2),
          path(`members/${memberships[4]}`),
          { roleId: roles.get('MEMBER') },
          'patch',
        )
      ).status,
    ).toBe(200);
    const first = await (
      await login(0)
    )
      .get(`/api/v1/${path('members')}?limit=1`)
      .expect(200);
    expect(first.body.members).toHaveLength(1);
    expect(first.body.total).toBe(5);
    const next = await (
      await login(0)
    )
      .get(`/api/v1/${path('members')}?limit=1&cursor=${first.body.nextCursor}`)
      .expect(200);
    expect(next.body.members[0].id).not.toBe(first.body.members[0].id);
    await (
      await login(0)
    )
      .get(`/api/v1/${path('members')}?cursor=${foreignMembership}`)
      .expect(400);
    await (
      await login(0)
    )
      .get(`/api/v1/${path('members')}?limit=10000`)
      .expect(400);
    const match = await (
      await login(0)
    )
      .get(`/api/v1/${path('members')}?q=${encodeURIComponent(emails[4]!)}`)
      .expect(200);
    expect(
      match.body.members.map((member: { id: string }) => member.id),
    ).toEqual([memberships[4]]);
  });
  it('prevents removing or demoting the last owner', async () => {
    const demote = await signed(
      await login(0),
      path(`members/${memberships[0]}`),
      { roleId: roles.get('MEMBER') },
      'patch',
    );
    expect(demote.status).toBe(409);
    expect(demote.body.code).toBe('LAST_OWNER');
    expect(
      (
        await signed(
          await login(0),
          path(`members/${memberships[0]}`),
          {},
          'delete',
        )
      ).body.code,
    ).toBe('LAST_OWNER');
  });
  it('serializes simultaneous owner demotions so an organization always keeps an owner', async () => {
    const isolated = await createOrganization(await login(0), 'ownership');
    const ownerRole = await db.role.findFirstOrThrow({
      where: { organizationId: isolated.id, key: 'OWNER' },
    });
    const memberRole = await db.role.findFirstOrThrow({
      where: { organizationId: isolated.id, key: 'MEMBER' },
    });
    const second = await db.organizationMembership.create({
      data: {
        organizationId: isolated.id,
        userId: users[1]!,
        roleId: ownerRole.id,
      },
    });
    const responses = await Promise.all([
      signed(
        await login(0),
        path(`members/${isolated.membership.id}`, isolated.id),
        { roleId: memberRole.id },
        'patch',
      ),
      signed(
        await login(1),
        path(`members/${second.id}`, isolated.id),
        { roleId: memberRole.id },
        'patch',
      ),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 409,
    ]);
    expect(
      await db.organizationMembership.count({
        where: { organizationId: isolated.id, role: { key: 'OWNER' } },
      }),
    ).toBe(1);
  });
  it('removes only scoped membership, team assignments and selected context, preserving account sessions', async () => {
    const member = await login(4);
    const team = await db.team.create({
      data: { organizationId, name: `Removal ${run}` },
    });
    await db.teamMembership.create({
      data: {
        organizationId,
        teamId: team.id,
        organizationMembershipId: memberships[4]!,
      },
    });
    expect(
      (
        await signed(
          await login(0),
          path(`members/${memberships[4]}`),
          {},
          'delete',
        )
      ).status,
    ).toBe(200);
    try {
      await member.get(`/api/v1/${path('members')}`).expect(404);
      expect(
        await db.teamMembership.count({
          where: { organizationId, organizationMembershipId: memberships[4]! },
        }),
      ).toBe(0);
      expect(
        await db.session.count({
          where: { userId: users[4]!, activeOrganizationId: organizationId },
        }),
      ).toBe(0);
      expect(
        await db.session.count({
          where: { userId: users[4]!, revokedAt: null },
        }),
      ).toBeGreaterThan(0);
      expect(
        await db.organizationMembership.count({
          where: { id: foreignMembership, organizationId: foreignId },
        }),
      ).toBe(1);
    } finally {
      await db.organizationMembership.create({
        data: {
          id: memberships[4]!,
          organizationId,
          userId: users[4]!,
          roleId: roles.get('MEMBER')!,
        },
      });
    }
  });
  it('queues a scoped invitation without exposing its credential and lists the pending role', async () => {
    const email = `queued-${run}@example.test`;
    const response = await signed(await login(0), path('invitations'), {
      email: email,
      roleId: roles.get('VIEWER'),
    });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ ok: true });
    const listing = await (
      await login(0)
    )
      .get(`/api/v1/${path('invitations')}`)
      .expect(200);
    expect(listing.body.invitations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          email: email,
          status: 'PENDING',
          role: expect.objectContaining({ key: 'VIEWER' }),
        }),
      ]),
    );
    expect(JSON.stringify(listing.body)).not.toMatch(
      /tokenHash|payload|passwordHash/,
    );
  });
  it('rechecks a demoted actor and transaction-time session revocation instead of trusting a cached login', async () => {
    await db.organizationMembership.update({
      where: { id: memberships[2]! },
      data: { roleId: roles.get('VIEWER')! },
    });
    try {
      expect(
        (
          await signed(
            await login(2),
            path(`members/${memberships[4]}`),
            { roleId: roles.get('VIEWER') },
            'patch',
          )
        ).status,
      ).toBe(403);
    } finally {
      await db.organizationMembership.update({
        where: { id: memberships[2]! },
        data: { roleId: roles.get('ADMIN')! },
      });
    }
    const agent = request.agent(app.getHttpServer());
    expect(
      (await signed(agent, 'auth/login', { email: emails[0], password }))
        .status,
    ).toBe(200);
    const snapshot = (await agent.get('/api/v1/auth/session')).body;
    const session = await db.session.findUniqueOrThrow({
      where: { id: snapshot.session.id as string },
    });
    await db.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    await expect(
      app.get(MembersService).changeRole(
        {
          account: {
            id: session.id,
            userId: session.userId,
            activeOrganizationId: session.activeOrganizationId,
            expiresAt: session.expiresAt,
            user: snapshot.user,
          },
          tenant: {
            userId: users[0]!,
            organizationId,
            membershipId: memberships[0]!,
          },
        },
        memberships[4]!,
        roles.get('VIEWER')!,
      ),
    ).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    expect(
      (
        await db.organizationMembership.findUniqueOrThrow({
          where: { id: memberships[4]! },
        })
      ).roleId,
    ).toBe(roles.get('MEMBER'));
  });
  it('delivers a real invitation and accepts only the matching verified recipient once', async () => {
    expect(
      (
        await signed(await login(0), path('invitations'), {
          email: emails[6],
          roleId: roles.get('VIEWER'),
        })
      ).status,
    ).toBe(201);
    const { invitation, token, job } = await credential(emails[6]!);
    await app.get(MailService).flush();
    expect(
      (await db.mailDelivery.findUniqueOrThrow({ where: { id: job.id } }))
        .sentAt,
    ).not.toBeNull();
    const mail = await fetch(
      `http://127.0.0.1:58025/api/v1/search?query=${encodeURIComponent(`to:${emails[6]} subject:"Your CRM Platform workspace invitation"`)}`,
    );
    expect(
      ((await mail.json()) as { messages: unknown[] }).messages.length,
    ).toBeGreaterThan(0);
    expect(
      (await signed(await login(1), 'invitations/inspect', { token })).body
        .code,
    ).toBe('INVITATION_EMAIL_MISMATCH');
    await (
      await login(6)
    )
      .post('/api/v1/invitations/accept')
      .send({ token })
      .expect(403);
    const preview = await signed(await login(6), 'invitations/inspect', {
      token,
    });
    expect(preview.status).toBe(200);
    expect(preview.body.role).toBe('Viewer');
    const accepted = await signed(await login(6), 'invitations/accept', {
      token,
    });
    expect(accepted.status).toBe(200);
    expect(accepted.body.organization.id).toBe(organizationId);
    expect(accepted.body.organization.membership.role.key).toBe('VIEWER');
    expect(
      (await db.invitation.findUniqueOrThrow({ where: { id: invitation.id } }))
        .acceptedAt,
    ).not.toBeNull();
    expect(
      (await (await login(6)).get('/api/v1/organizations')).body
        .activeOrganization.id,
    ).toBe(organizationId);
    expect(
      (await signed(await login(6), 'invitations/accept', { token })).body.code,
    ).toBe('INVALID_INVITATION');
    expect(
      await db.organizationMembership.count({
        where: { organizationId, userId: users[6]! },
      }),
    ).toBe(1);
  });
  it('blocks unauthorized invitation roles, duplicate pending requests and existing members', async () => {
    const email = `pending-${run}@example.test`;
    for (const key of ['OWNER', 'ADMIN'] as const)
      expect(
        (
          await signed(await login(2), path('invitations'), {
            email,
            roleId: roles.get(key),
          })
        ).status,
      ).toBe(403);
    expect(
      (
        await signed(await login(5), path('invitations'), {
          email,
          roleId: roles.get('VIEWER'),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await signed(await login(0), path('invitations'), {
          email,
          roleId: foreignRole,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await signed(await login(0), path('invitations'), {
          email: emails[4],
          roleId: roles.get('VIEWER'),
        })
      ).body.code,
    ).toBe('ALREADY_MEMBER');
    expect(
      (
        await signed(await login(2), path('invitations'), {
          email,
          roleId: roles.get('MEMBER'),
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await signed(await login(0), path('invitations'), {
          email,
          roleId: roles.get('MEMBER'),
        })
      ).body.code,
    ).toBe('INVITATION_PENDING');
    const listing = await (
      await login(0)
    )
      .get(`/api/v1/${path('invitations')}?limit=1`)
      .expect(200);
    expect(listing.body.invitations).toHaveLength(1);
    await (await login(5)).get(`/api/v1/${path('invitations')}`).expect(403);
    await (await login(1)).get(`/api/v1/${path('invitations')}`).expect(404);
    await (
      await login(0)
    )
      .get(`/api/v1/${path('invitations')}?cursor=${randomUUID()}`)
      .expect(400);
  });
  it('rotates resend credentials, consumes concurrent acceptance once and does not overwrite an existing role', async () => {
    expect(
      (
        await signed(await login(0), path('invitations'), {
          email: emails[7],
          roleId: roles.get('MEMBER'),
        })
      ).status,
    ).toBe(201);
    const original = await credential(emails[7]!);
    const resend = await signed(
      await login(0),
      path(`invitations/${original.invitation.id}/resend`),
    );
    expect(resend.status).toBe(200);
    const replacement = await credential(emails[7]!);
    expect(replacement.token).not.toBe(original.token);
    expect(
      (
        await signed(await login(7), 'invitations/inspect', {
          token: original.token,
        })
      ).body.code,
    ).toBe('INVALID_INVITATION');
    await db.organizationMembership.create({
      data: { organizationId, userId: users[7]!, roleId: roles.get('VIEWER')! },
    });
    const responses = await Promise.all([
      signed(await login(7), 'invitations/accept', {
        token: replacement.token,
      }),
      signed(await login(7), 'invitations/accept', {
        token: replacement.token,
      }),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 400,
    ]);
    expect(
      (
        await db.organizationMembership.findFirstOrThrow({
          where: { organizationId, userId: users[7]! },
        })
      ).roleId,
    ).toBe(roles.get('VIEWER'));
    expect(
      await db.mailDelivery.count({
        where: { invitationId: original.invitation.id, sentAt: null },
      }),
    ).toBe(0);
  });
  it('revokes and expires invitations and scopes invitation IDs and mail references', async () => {
    const email = `revoke-${run}@example.test`;
    expect(
      (
        await signed(await login(0), path('invitations'), {
          email,
          roleId: roles.get('OWNER'),
        })
      ).status,
    ).toBe(201);
    const issued = await credential(email);
    expect(
      (
        await signed(
          await login(2),
          path(`invitations/${issued.invitation.id}/resend`),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await signed(
          await login(2),
          path(`invitations/${issued.invitation.id}/revoke`),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await signed(
          await login(1),
          path(`invitations/${issued.invitation.id}/revoke`, foreignId),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await signed(
          await login(0),
          path(`invitations/${issued.invitation.id}/revoke`),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await signed(await login(6), 'invitations/inspect', {
          token: issued.token,
        })
      ).body.code,
    ).toBe('INVALID_INVITATION');
    expect(
      await db.mailDelivery.count({
        where: { invitationId: issued.invitation.id, sentAt: null },
      }),
    ).toBe(0);
    expect(
      (
        await signed(await login(0), path('invitations'), {
          email,
          roleId: roles.get('VIEWER'),
        })
      ).status,
    ).toBe(201);
    const expired = await credential(email);
    await db.invitation.update({
      where: { id: expired.invitation.id },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    expect(
      (
        await signed(await login(6), 'invitations/accept', {
          token: expired.token,
        })
      ).body.code,
    ).toBe('INVALID_INVITATION');
    await expect(
      db.mailDelivery.create({
        data: {
          userId: users[0]!,
          kind: 'membership-invitation',
          organizationId: foreignId,
          invitationId: issued.invitation.id,
          invitationTokenHash: expired.invitation.tokenHash,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });
  it('invalidates issued invitations and pending mail when an inviter is removed', async () => {
    const email = `removed-inviter-${run}@example.test`;
    expect(
      (
        await signed(await login(2), path('invitations'), {
          email,
          roleId: roles.get('VIEWER'),
        })
      ).status,
    ).toBe(201);
    const issued = await credential(email);
    expect(
      (
        await signed(
          await login(0),
          path(`members/${memberships[2]}`),
          {},
          'delete',
        )
      ).status,
    ).toBe(200);
    try {
      expect(
        (
          await signed(await login(6), 'invitations/inspect', {
            token: issued.token,
          })
        ).body.code,
      ).toBe('INVALID_INVITATION');
      expect(
        await db.invitation.count({ where: { id: issued.invitation.id } }),
      ).toBe(0);
      expect(
        await db.mailDelivery.count({
          where: { invitationId: issued.invitation.id },
        }),
      ).toBe(0);
    } finally {
      await db.organizationMembership.create({
        data: {
          id: memberships[2]!,
          organizationId,
          userId: users[2]!,
          roleId: roles.get('ADMIN')!,
        },
      });
    }
  });
  it('revalidates inviter grants before acceptance and SMTP delivery', async () => {
    const email = emails[6]!;
    expect(
      (
        await signed(await login(2), path('invitations'), {
          email,
          roleId: roles.get('VIEWER'),
        })
      ).status,
    ).toBe(201);
    const issued = await credential(email);
    await db.organizationMembership.update({
      where: { id: memberships[2]! },
      data: { roleId: roles.get('VIEWER')! },
    });
    try {
      expect(
        (
          await signed(await login(6), 'invitations/accept', {
            token: issued.token,
          })
        ).body.code,
      ).toBe('INVALID_INVITATION');
      await app.get(MailService).flush();
      const job = await db.mailDelivery.findUniqueOrThrow({
        where: { id: issued.job.id },
      });
      expect(job.sentAt).toBeNull();
      expect(job.payload).toBeNull();
      expect(job.attempts).toBe(5);
    } finally {
      await db.organizationMembership.update({
        where: { id: memberships[2]! },
        data: { roleId: roles.get('ADMIN')! },
      });
    }
  });
  async function createTeam(index: number, name: string, id = organizationId) {
    const response = await signed(await login(index), path('teams', id), {
      name,
      description: 'A real workspace team',
    });
    expect(response.status).toBe(201);
    return response.body.team as {
      id: string;
      name: string;
      memberCount: number;
    };
  }
  it('supports authorized team create, edit, details, idempotent assignment, removal and deletion', async () => {
    const team = await createTeam(3, 'Growth');
    expect(
      (
        await signed(
          await login(3),
          path(`teams/${team.id}`),
          { name: 'Growth updated', description: 'Updated description' },
          'patch',
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await (
          await login(5)
        )
          .get(`/api/v1/${path(`teams/${team.id}`)}`)
          .expect(200)
      ).body.team.name,
    ).toBe('Growth updated');
    for (let attempt = 0; attempt < 2; attempt++)
      expect(
        (
          await signed(
            await login(3),
            path(`teams/${team.id}/members/${memberships[4]}`),
            {},
            'put',
          )
        ).status,
      ).toBe(200);
    expect(
      await db.teamMembership.count({
        where: { teamId: team.id, organizationId },
      }),
    ).toBe(1);
    const people = await (
      await login(5)
    )
      .get(`/api/v1/${path(`teams/${team.id}/members`)}`)
      .expect(200);
    expect(people.body.members[0].membershipId).toBe(memberships[4]);
    expect(
      (
        await (
          await login(3)
        )
          .get(`/api/v1/${path(`teams/${team.id}`)}`)
          .expect(200)
      ).body.team.memberCount,
    ).toBe(1);
    expect(
      (
        await signed(
          await login(3),
          path(`teams/${team.id}/members/${memberships[4]}`),
          {},
          'delete',
        )
      ).status,
    ).toBe(200);
    expect(
      (await signed(await login(3), path(`teams/${team.id}`), {}, 'delete'))
        .status,
    ).toBe(200);
    await (
      await login(0)
    )
      .get(`/api/v1/${path(`teams/${team.id}`)}`)
      .expect(404);
  });
  it('keeps read-only roles read-only and rejects unvalidated team identity fields', async () => {
    const team = await createTeam(0, 'Read only');
    await (await login(4)).get(`/api/v1/${path('teams')}`).expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/${path('teams')}`)
      .expect(401);
    expect(
      (await signed(await login(4), path('teams'), { name: 'Denied' })).status,
    ).toBe(403);
    expect(
      (
        await signed(
          await login(5),
          path(`teams/${team.id}`),
          { name: 'Denied' },
          'patch',
        )
      ).status,
    ).toBe(403);
    expect(
      (await signed(await login(5), path(`teams/${team.id}`), {}, 'delete'))
        .status,
    ).toBe(403);
    expect(
      (
        await signed(
          await login(4),
          path(`teams/${team.id}/members/${memberships[4]}`),
          {},
          'put',
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await signed(
          await login(4),
          path(`teams/${team.id}/members/${memberships[4]}`),
          {},
          'delete',
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await signed(await login(0), path('teams'), {
          name: 'Injected',
          organizationId: foreignId,
        })
      ).status,
    ).toBe(400);
    expect(
      (await signed(await login(0), path('teams'), { name: '' })).status,
    ).toBe(400);
  });
  it('denies foreign teams, members and cursors independently of forged headers', async () => {
    const own = await createTeam(0, 'Own team');
    const foreign = await createTeam(1, 'Foreign team', foreignId);
    await (
      await login(0)
    )
      .get(`/api/v1/${path(`teams/${foreign.id}`)}`)
      .set('X-Organization-Id', foreignId)
      .expect(404);
    await (
      await login(1)
    )
      .get(`/api/v1/${path(`teams/${own.id}`)}`)
      .expect(404);
    expect(
      (
        await signed(
          await login(0),
          path(`teams/${own.id}/members/${foreignMembership}`),
          {},
          'put',
        )
      ).status,
    ).toBe(404);
    expect(
      (await signed(await login(0), path(`teams/${foreign.id}`), {}, 'delete'))
        .status,
    ).toBe(404);
    await (
      await login(0)
    )
      .get(`/api/v1/${path('teams')}?cursor=${foreign.id}`)
      .expect(400);
    await (
      await login(0)
    )
      .get(`/api/v1/${path('teams')}?limit=10000`)
      .expect(400);
    await (
      await login(0)
    )
      .get(`/api/v1/${path('teams')}?organizationId=${foreignId}`)
      .expect(400);
    const listing = await (
      await login(0)
    )
      .get(`/api/v1/${path('teams')}`)
      .expect(200);
    expect(
      listing.body.teams.some((row: { id: string }) => row.id === foreign.id),
    ).toBe(false);
  });
  it('reports safe team name conflicts and bounded searched team-member pages', async () => {
    const team = await createTeam(0, 'Duplicate');
    await createTeam(0, 'Second page');
    const duplicate = await signed(await login(0), path('teams'), {
      name: 'Duplicate',
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('TEAM_NAME_UNAVAILABLE');
    expect(
      (
        await signed(
          await login(0),
          path(`teams/${team.id}/members/${memberships[4]}`),
          {},
          'put',
        )
      ).status,
    ).toBe(200);
    const matched = await (
      await login(0)
    )
      .get(
        `/api/v1/${path(`teams/${team.id}/members`)}?q=${encodeURIComponent(emails[4]!)}&limit=1`,
      )
      .expect(200);
    expect(matched.body.total).toBe(1);
    expect(matched.body.members[0].membershipId).toBe(memberships[4]);
    await (
      await login(0)
    )
      .get(`/api/v1/${path(`teams/${team.id}/members`)}?cursor=${randomUUID()}`)
      .expect(400);
    const page = await (
      await login(0)
    )
      .get(`/api/v1/${path('teams')}?limit=1`)
      .expect(200);
    expect(page.body.teams).toHaveLength(1);
    expect(page.body.nextCursor).not.toBeNull();
    const next = await (
      await login(0)
    )
      .get(`/api/v1/${path('teams')}?limit=1&cursor=${page.body.nextCursor}`)
      .expect(200);
    expect(next.body.teams[0].id).not.toBe(page.body.teams[0].id);
  });
  it('serializes simultaneous owner removals and rejects admin removal of peers or owners', async () => {
    for (const id of [memberships[0]!, memberships[2]!])
      expect(
        (await signed(await login(2), path(`members/${id}`), {}, 'delete'))
          .status,
      ).toBe(403);
    const isolated = await createOrganization(await login(0), 'deletion');
    const owner = await db.role.findFirstOrThrow({
      where: { organizationId: isolated.id, key: 'OWNER' },
    });
    const second = await db.organizationMembership.create({
      data: {
        organizationId: isolated.id,
        userId: users[1]!,
        roleId: owner.id,
      },
    });
    const responses = await Promise.all([
      signed(
        await login(0),
        path(`members/${isolated.membership.id}`, isolated.id),
        {},
        'delete',
      ),
      signed(
        await login(1),
        path(`members/${second.id}`, isolated.id),
        {},
        'delete',
      ),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 409,
    ]);
    expect(
      await db.organizationMembership.count({
        where: { organizationId: isolated.id, role: { key: 'OWNER' } },
      }),
    ).toBe(1);
  });
  it('rolls back invitation acceptance when the authenticated session was revoked after its guard', async () => {
    expect(
      (
        await signed(await login(0), path('invitations'), {
          email: emails[6],
          roleId: roles.get('VIEWER'),
        })
      ).status,
    ).toBe(201);
    const issued = await credential(emails[6]!);
    const agent = await login(6);
    const snapshot = (await agent.get('/api/v1/auth/session')).body;
    const session = await db.session.findUniqueOrThrow({
      where: { id: snapshot.session.id as string },
    });
    await db.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    await expect(
      app
        .get(InvitationAcceptanceService)
        .accept(
          {
            id: session.id,
            userId: session.userId,
            activeOrganizationId: session.activeOrganizationId,
            expiresAt: session.expiresAt,
            user: snapshot.user,
          },
          issued.token,
        ),
    ).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    expect(
      (
        await db.invitation.findUniqueOrThrow({
          where: { id: issued.invitation.id },
        })
      ).acceptedAt,
    ).toBeNull();
    expect(
      await db.organizationMembership.count({
        where: { organizationId, userId: users[6]! },
      }),
    ).toBe(0);
  });
  it('refreshes access permissions passively without extending idle sessions', async () => {
    const agent = await login(0);
    const snapshot = (await agent.get('/api/v1/auth/session')).body;
    const before = new Date(Date.now() - 10 * 60_000);
    await db.session.update({
      where: { id: snapshot.session.id as string },
      data: { lastSeenAt: before },
    });
    const access = await agent.get(`/api/v1/${path('access')}`).expect(200);
    expect(access.headers['cache-control']).toBe('no-store');
    expect(
      (
        await db.session.findUniqueOrThrow({
          where: { id: snapshot.session.id as string },
        })
      ).lastSeenAt,
    ).toEqual(before);
    await agent.get(`/api/v1/${path('members')}`).expect(200);
    expect(
      (
        await db.session.findUniqueOrThrow({
          where: { id: snapshot.session.id as string },
        })
      ).lastSeenAt.getTime(),
    ).toBeGreaterThan(before.getTime());
  });
});
