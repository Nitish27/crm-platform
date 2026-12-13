import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { APP_CONFIG, parseEnvironment } from '../src/config/environment.js';
import { configureApp } from '../src/common/configure-app.js';
import { DatabaseService } from '../src/infrastructure/database.service.js';
import { MailService } from '../src/mail/mail.service.js';
import { hashPassword } from '../src/auth/password.js';
import type { RoleKey } from '@crm/contracts';

export class SettingsFixture {
  app!: INestApplication;
  db!: DatabaseService['client'];
  hash = '';
  readonly password = 'a long settings fixture passphrase';
  readonly config = parseEnvironment({
    ...process.env,
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    AUTH_RATE_NAMESPACE: `crm:settings-test:${randomUUID()}`,
  });
  users: string[] = [];
  emails: string[] = [];
  organizations: string[] = [];
  memberships: string[] = [];
  roles = new Map<RoleKey, string>();
  agents = new Map<number, ReturnType<typeof request.agent>>();
  async start() {
    const url = new URL(process.env.DATABASE_URL ?? '');
    if (
      !['postgres:', 'postgresql:'].includes(url.protocol) ||
      !decodeURIComponent(url.pathname).endsWith('_test')
    )
      throw new Error('Settings fixtures require a dedicated test database');
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(APP_CONFIG)
      .useValue(this.config)
      .overrideProvider(MailService)
      .useFactory({
        factory: (database: DatabaseService) => {
          const mail = new MailService(this.config, database);
          mail.onModuleInit = () => {};
          return mail;
        },
        inject: [DatabaseService],
      })
      .compile();
    this.app = module.createNestApplication();
    configureApp(this.app, this.config);
    await this.app.init();
    this.db = this.app.get(DatabaseService).client;
    this.hash = await hashPassword(this.password);
  }
  async seed() {
    this.agents.clear();
    this.roles.clear();
    this.users = [];
    this.organizations = [];
    this.memberships = [];
    this.emails = Array.from(
      { length: 3 },
      () => `settings-${randomUUID()}@example.test`,
    );
    for (const email of this.emails) {
      const user = await this.db.user.create({
        data: {
          email,
          name: 'Settings tester',
          passwordHash: this.hash,
          emailVerifiedAt: new Date(),
        },
      });
      this.users.push(user.id);
    }
    for (const index of [0, 2]) {
      const result = await this.mutate(
        index,
        'organizations',
        {
          name: `Settings workspace ${index}`,
          slug: `settings-${randomUUID()}`,
          requestKey: randomUUID(),
        },
        'post',
      );
      expect(result.status).toBe(201);
      this.organizations.push(result.body.organization.id as string);
      this.memberships[index] = result.body.organization.membership
        .id as string;
    }
    for (const role of await this.db.role.findMany({
      where: { organizationId: this.organizations[0]! },
    }))
      this.roles.set(role.key, role.id);
    this.memberships[1] = (
      await this.db.organizationMembership.create({
        data: {
          organizationId: this.organizations[0]!,
          userId: this.users[1]!,
          roleId: this.roles.get('MEMBER')!,
        },
      })
    ).id;
  }
  async agent(index = 0) {
    if (this.agents.has(index)) return this.agents.get(index)!;
    const agent = request.agent(this.app.getHttpServer());
    const proof = await agent.get('/api/v1/auth/session');
    await agent
      .post('/api/v1/auth/login')
      .set('Origin', this.config.WEB_ORIGIN)
      .set('X-CSRF-Token', proof.body.csrfToken)
      .send({ email: this.emails[index], password: this.password })
      .expect(200);
    this.agents.set(index, agent);
    return agent;
  }
  async mutate(
    index: number,
    path: string,
    body: object = {},
    method: 'post' | 'patch' | 'put' | 'delete' = 'patch',
  ) {
    const agent = await this.agent(index);
    const proof = await agent.get('/api/v1/auth/session');
    return agent[method](`/api/v1/${path}`)
      .set('Origin', this.config.WEB_ORIGIN)
      .set('X-CSRF-Token', proof.body.csrfToken)
      .send(body);
  }
  path(tail: string, organizationId = this.organizations[0]!) {
    return `organizations/${organizationId}/${tail}`;
  }
  async cleanup() {
    if (!this.db) return;
    await this.db.invitation.deleteMany({
      where: { organizationId: { in: this.organizations } },
    });
    await this.db.deal.deleteMany({
      where: { organizationId: { in: this.organizations } },
    });
    await this.db.lead.deleteMany({
      where: { organizationId: { in: this.organizations } },
    });
    await this.db.contact.deleteMany({
      where: { organizationId: { in: this.organizations } },
    });
    await this.db.company.deleteMany({
      where: { organizationId: { in: this.organizations } },
    });
    await this.db.organizationMembership.deleteMany({
      where: { organizationId: { in: this.organizations } },
    });
    await this.db.organization.deleteMany({
      where: { id: { in: this.organizations } },
    });
    await this.db.user.deleteMany({ where: { id: { in: this.users } } });
  }
  async close() {
    await this.app?.close();
  }
}
