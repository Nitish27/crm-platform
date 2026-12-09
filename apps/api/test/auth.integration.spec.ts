import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthModule } from '../src/auth/auth.module.js';
import { APP_CONFIG, parseEnvironment } from '../src/config/environment.js';
import { configureApp } from '../src/common/configure-app.js';
import { DatabaseService } from '../src/infrastructure/database.service.js';
import { MailService } from '../src/mail/mail.service.js';
import { decryptMail } from '../src/mail/mail-crypto.js';
import { hashToken } from '../src/auth/auth-crypto.js';
import { authSessionSchema, sessionListSchema } from '@crm/contracts';

let safeDatabase = false;
try {
  const url = new URL(process.env.DATABASE_URL ?? '');
  safeDatabase =
    ['postgres:', 'postgresql:'].includes(url.protocol) &&
    decodeURIComponent(url.pathname).endsWith('_test');
} catch {
  /* Validate before constructing a database client or registering hooks. */
}
if (!safeDatabase) throw new Error('A dedicated test database is required');

describe('persistent authentication HTTP flows', () => {
  let app: INestApplication;
  let db: DatabaseService['client'];
  const suffix = randomUUID();
  const email = `auth-${suffix}@example.test`;
  const password = 'a long and memorable password';
  const config = parseEnvironment({
    ...process.env,
    NODE_ENV: 'test',
    AUTH_RATE_NAMESPACE: `crm:test:${suffix}`,
  });

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AuthModule] })
      .overrideProvider(APP_CONFIG)
      .useValue(config)
      .overrideProvider(MailService)
      .useFactory({
        factory: (database: DatabaseService) => {
          const mail = new MailService(config, database);
          // Keep delivery explicit so assertions can inspect pending encryption before SMTP.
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
  });

  async function pendingToken(address: string, kind: string): Promise<string> {
    const job = await db.mailDelivery.findFirstOrThrow({
      where: { user: { email: address }, kind, sentAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!job.payload) throw new Error('Expected encrypted pending mail');
    const payload = decryptMail(config.AUTH_SECRET, job.payload);
    const token = payload.text.match(/#token=([a-f0-9]{64})/)?.[1];
    if (!token) throw new Error('Expected an account link');
    expect(job.payload.includes(token)).toBe(false);
    return token;
  }

  type Agent = ReturnType<typeof request.agent>;
  async function signed(
    agent: Agent,
    path: string,
    body: object = {},
    method: 'post' | 'delete' = 'post',
  ) {
    const seed = await agent.get('/api/v1/auth/session').expect(200);
    return agent[method](`/api/v1/auth/${path}`)
      .set('Origin', config.WEB_ORIGIN)
      .set('X-CSRF-Token', seed.body.csrfToken)
      .send(body);
  }
  async function verifiedAccount(label: string) {
    const agent = request.agent(app.getHttpServer());
    const address = `${label}-${suffix}@example.test`;
    expect(
      (
        await signed(agent, 'register', {
          name: 'Account test',
          email: address,
          password,
        })
      ).status,
    ).toBe(202);
    expect(
      (
        await signed(agent, 'verify-email', {
          token: await pendingToken(address, 'verify'),
        })
      ).status,
    ).toBe(200);
    const login = await signed(agent, 'login', { email: address, password });
    expect(login.status).toBe(200);
    const view = authSessionSchema.parse(login.body);
    if (!view.user || !view.session)
      throw new Error('Expected an authenticated account');
    return {
      agent,
      address,
      view: { ...view, user: view.user, session: view.session },
    };
  }
  afterAll(async () => {
    if (db)
      await db.user.deleteMany({
        where: { email: { endsWith: `${suffix}@example.test` } },
      });
    await app?.close();
  });

  it('registers a hashed, unverified account and returns the same safe acknowledgement for duplicates', async () => {
    const agent = request.agent(app.getHttpServer());
    const seed = await agent.get('/api/v1/auth/session').expect(200);
    const register = () =>
      agent
        .post('/api/v1/auth/register')
        .set('Origin', config.WEB_ORIGIN)
        .set('X-CSRF-Token', seed.body.csrfToken)
        .send({ name: 'Account test', email: email.toUpperCase(), password });
    const first = await register().expect(202);
    const second = await register().expect(202);
    expect(first.body).toEqual({ ok: true });
    expect(second.body).toEqual(first.body);
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(
      await db.emailVerificationToken.count({ where: { userId: user.id } }),
    ).toBe(1);
    expect(JSON.stringify(first.body)).not.toMatch(/password|token|userId/i);
    await agent
      .post('/api/v1/auth/login')
      .set('Origin', config.WEB_ORIGIN)
      .set('X-CSRF-Token', seed.body.csrfToken)
      .send({ email, password })
      .expect(401);
  });

  it('consumes verification once and issues only a hashed, revocable cookie session', async () => {
    const agent = request.agent(app.getHttpServer());
    const address = `verified-${suffix}@example.test`;
    const seed = await agent.get('/api/v1/auth/session').expect(200);
    const post = (path: string, body: object) =>
      agent
        .post(`/api/v1/auth/${path}`)
        .set('Origin', config.WEB_ORIGIN)
        .set('X-CSRF-Token', seed.body.csrfToken)
        .send(body);
    await post('register', {
      name: 'Verified user',
      email: address,
      password,
    }).expect(202);
    const token = await pendingToken(address, 'verify');
    const stored = await db.emailVerificationToken.findUniqueOrThrow({
      where: { tokenHash: hashToken(token) },
    });
    expect(stored.usedAt).toBeNull();
    await agent.get(`/api/v1/auth/verify-email?token=${token}`).expect(404);
    expect(
      (
        await db.emailVerificationToken.findUniqueOrThrow({
          where: { id: stored.id },
        })
      ).usedAt,
    ).toBeNull();
    await post('verify-email', { token }).expect(200);
    await post('verify-email', { token }).expect(400);
    const loggedIn = await post('login', { email: address, password }).expect(
      200,
    );
    const session = authSessionSchema.parse(loggedIn.body);
    if (!session.session) throw new Error('Expected a cookie session');
    expect(session.user?.email).toBe(address);
    expect(JSON.stringify(session)).not.toMatch(
      /passwordHash|tokenHash|userAgent/,
    );
    expect(loggedIn.headers['cache-control']).toContain('no-store');
    const cookieHeaders = loggedIn.headers['set-cookie'];
    const cookie = (
      Array.isArray(cookieHeaders) ? cookieHeaders : [cookieHeaders]
    ).find((value: string) => value?.startsWith('crm_session='));
    expect(String(cookie)).toMatch(/HttpOnly.*SameSite=Lax/);
    const raw = String(cookie).split(';')[0]?.split('=')[1] ?? '';
    expect(/^[a-f0-9]{64}$/.test(raw)).toBe(true);
    expect(
      (
        await db.session.findUniqueOrThrow({
          where: { id: session.session.id },
        })
      ).tokenHash === hashToken(raw),
    ).toBe(true);
    const refreshed = await agent.get('/api/v1/auth/session').expect(200);
    expect(authSessionSchema.parse(refreshed.body).user?.id).toBe(
      session.user?.id,
    );
    const list = await agent.get('/api/v1/auth/sessions').expect(200);
    expect(sessionListSchema.parse(list.body).sessions).toHaveLength(1);
    await request(app.getHttpServer()).get('/api/v1/auth/sessions').expect(401);
  });

  it('rotates login credentials and enforces ownership for session revocation and logout', async () => {
    const alice = await verifiedAccount('alice');
    const bob = await verifiedAccount('bob');
    const second = request.agent(app.getHttpServer());
    expect(
      (await signed(second, 'login', { email: alice.address, password }))
        .status,
    ).toBe(200);
    const relogin = await signed(alice.agent, 'login', {
      email: alice.address,
      password,
    });
    expect(relogin.status).toBe(200);
    expect(authSessionSchema.parse(relogin.body).session?.id).not.toBe(
      alice.view.session?.id,
    );
    expect(
      (
        await db.session.findUniqueOrThrow({
          where: { id: alice.view.session.id },
        })
      ).revokedAt,
    ).not.toBeNull();
    const forbidden = await signed(
      alice.agent,
      `sessions/${bob.view.session?.id}`,
      {},
      'delete',
    );
    expect(forbidden.status).toBe(404);
    expect(
      (
        await signed(alice.agent, 'sessions/revoke-others', {
          password: 'incorrect password',
        })
      ).status,
    ).toBe(401);
    expect(
      (await signed(alice.agent, 'sessions/revoke-others', { password }))
        .status,
    ).toBe(200);
    await second.get('/api/v1/auth/sessions').expect(401);
    await bob.agent.get('/api/v1/auth/sessions').expect(200);
    expect((await signed(alice.agent, 'logout')).status).toBe(200);
    await alice.agent.get('/api/v1/auth/sessions').expect(401);
    expect(
      authSessionSchema.parse(
        (await alice.agent.get('/api/v1/auth/session').expect(200)).body,
      ).user,
    ).toBeNull();
  });

  it('recovers passwords atomically, revokes every session, and rejects expired or replayed links', async () => {
    const account = await verifiedAccount('recovery');
    const second = request.agent(app.getHttpServer());
    expect(
      (await signed(second, 'login', { email: account.address, password }))
        .status,
    ).toBe(200);
    const recovery = request.agent(app.getHttpServer());
    const missing = await signed(recovery, 'forgot-password', {
      email: `missing-${suffix}@example.test`,
    });
    const existing = await signed(recovery, 'forgot-password', {
      email: account.address,
    });
    expect(existing.status).toBe(202);
    expect(missing.status).toBe(202);
    expect(existing.body).toEqual(missing.body);
    const expired = await pendingToken(account.address, 'reset');
    await db.passwordResetToken.update({
      where: { tokenHash: hashToken(expired) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const newPassword = 'a different memorable passphrase';
    expect(
      (
        await signed(recovery, 'reset-password', {
          token: expired,
          password: newPassword,
        })
      ).status,
    ).toBe(400);
    expect(
      (await signed(recovery, 'forgot-password', { email: account.address }))
        .status,
    ).toBe(202);
    const token = await pendingToken(account.address, 'reset');
    const other = request.agent(app.getHttpServer());
    const results = await Promise.all([
      signed(recovery, 'reset-password', { token, password: newPassword }),
      signed(other, 'reset-password', { token, password: newPassword }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 400]);
    await account.agent.get('/api/v1/auth/sessions').expect(401);
    await second.get('/api/v1/auth/sessions').expect(401);
    expect(
      authSessionSchema.parse(
        (await recovery.get('/api/v1/auth/session').expect(200)).body,
      ).user,
    ).toBeNull();
    expect(
      (await signed(recovery, 'login', { email: account.address, password }))
        .status,
    ).toBe(401);
    expect(
      (
        await signed(recovery, 'login', {
          email: account.address,
          password: newPassword,
        })
      ).status,
    ).toBe(200);
    expect(
      (await signed(other, 'reset-password', { token, password: newPassword }))
        .status,
    ).toBe(400);
  });

  it('enforces absolute and idle expiry on the server and supports ending the current session', async () => {
    const account = await verifiedAccount('expiry');
    const lastActivity = new Date(Date.now() - 60000);
    await db.session.update({
      where: { id: account.view.session.id },
      data: { lastSeenAt: lastActivity },
    });
    await account.agent.get('/api/v1/auth/session').expect(200);
    expect(
      (
        await db.session.findUniqueOrThrow({
          where: { id: account.view.session.id },
        })
      ).lastSeenAt.getTime(),
    ).toBe(lastActivity.getTime());
    await account.agent.get('/api/v1/auth/sessions').expect(200);
    expect(
      (
        await db.session.findUniqueOrThrow({
          where: { id: account.view.session.id },
        })
      ).lastSeenAt.getTime(),
    ).toBeGreaterThan(lastActivity.getTime());
    await db.session.update({
      where: { id: account.view.session.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await account.agent.get('/api/v1/auth/sessions').expect(401);
    const next = await signed(account.agent, 'login', {
      email: account.address,
      password,
    });
    const id = authSessionSchema.parse(next.body).session?.id;
    if (!id) throw new Error('Expected a session');
    await db.session.update({
      where: { id },
      data: { lastSeenAt: new Date(Date.now() - 31 * 60000) },
    });
    await account.agent.get('/api/v1/auth/sessions').expect(401);
    const current = authSessionSchema.parse(
      (
        await signed(account.agent, 'login', {
          email: account.address,
          password,
        })
      ).body,
    ).session;
    if (!current) throw new Error('Expected a session');
    expect(
      (await signed(account.agent, `sessions/${current.id}`, {}, 'delete'))
        .status,
    ).toBe(200);
    await account.agent.get('/api/v1/auth/sessions').expect(401);
  });

  it('replaces verification links safely and returns uniform resend acknowledgements', async () => {
    const agent = request.agent(app.getHttpServer());
    const address = `resend-${suffix}@example.test`;
    expect(
      (
        await signed(agent, 'register', {
          name: 'Resend test',
          email: address,
          password,
        })
      ).status,
    ).toBe(202);
    const old = await pendingToken(address, 'verify');
    await db.emailVerificationToken.update({
      where: { tokenHash: hashToken(old) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await signed(agent, 'verify-email', { token: old })).status).toBe(
      400,
    );
    const found = await signed(agent, 'resend-verification', {
      email: address,
    });
    const absent = await signed(agent, 'resend-verification', {
      email: `absent-${suffix}@example.test`,
    });
    expect(found.status).toBe(202);
    expect(absent.status).toBe(202);
    expect(found.body).toEqual(absent.body);
    const token = await pendingToken(address, 'verify');
    expect(token === old).toBe(false);
    expect((await signed(agent, 'verify-email', { token: old })).status).toBe(
      400,
    );
    expect((await signed(agent, 'verify-email', { token })).status).toBe(200);
    expect(
      (await signed(agent, 'resend-verification', { email: address })).status,
    ).toBe(202);
  });

  it('uses real shared Redis limits for repeated invalid login attempts', async () => {
    const agent = request.agent(app.getHttpServer());
    const address = `unknown-${suffix}@example.test`;
    for (let attempt = 0; attempt < 10; attempt++)
      expect(
        (
          await signed(agent, 'login', {
            email: address,
            password: 'incorrect password',
          })
        ).status,
      ).toBe(401);
    const denied = await signed(agent, 'login', {
      email: address,
      password: 'incorrect password',
    });
    expect(denied.status).toBe(429);
    expect(denied.body.code).toBe('RATE_LIMITED');
    expect(Number(denied.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('rejects malicious fields and forged sessions without exposing internal values', async () => {
    const agent = request.agent(app.getHttpServer());
    const injected = await signed(agent, 'register', {
      name: '<script>alert(1)</script>',
      email: `malicious-${suffix}@example.test`,
      password,
      role: 'OWNER',
    });
    expect(injected.status).toBe(400);
    expect(injected.body.code).toBe('INVALID_INPUT');
    expect(JSON.stringify(injected.body)).not.toMatch(
      /script|OWNER|passwordHash|stack|SELECT/,
    );
    expect(
      (await signed(agent, 'login', { email: "' OR 1=1 --", password })).status,
    ).toBe(400);
    const forged = await request(app.getHttpServer())
      .get('/api/v1/auth/session')
      .set('Cookie', `crm_session=${'a'.repeat(64)}`)
      .expect(200);
    expect(authSessionSchema.parse(forged.body).user).toBeNull();
    expect(
      (await signed(agent, `sessions/${randomUUID()}`, {}, 'delete')).status,
    ).toBe(401);
  });

  it('retains encrypted mail after SMTP failure and erases it after a successful local retry', async () => {
    const account = await verifiedAccount('delivery');
    const user = await db.user.findUniqueOrThrow({
      where: { email: account.address },
    });
    const database = app.get(DatabaseService);
    const unavailable = new MailService({ ...config, SMTP_PORT: 1 }, database);
    const job = await db.$transaction((tx) =>
      unavailable.queue(tx, user.id, 'delivery-test', {
        to: user.email,
        subject: 'Authentication delivery check',
        text: 'Local delivery retry verified.',
      }),
    );
    await unavailable.flush();
    await unavailable.onModuleDestroy();
    const failed = await db.mailDelivery.findUniqueOrThrow({
      where: { id: job.id },
    });
    expect(failed.failedAt).not.toBeNull();
    expect(failed.payload).not.toBeNull();
    expect(failed.sentAt).toBeNull();
    await db.mailDelivery.update({
      where: { id: job.id },
      data: { nextAttemptAt: new Date(Date.now() - 1000) },
    });
    await app.get(MailService).flush();
    const delivered = await db.mailDelivery.findUniqueOrThrow({
      where: { id: job.id },
    });
    expect(delivered.sentAt).not.toBeNull();
    expect(delivered.payload).toBeNull();
    const response = await fetch(
      `http://127.0.0.1:58025/api/v1/search?query=${encodeURIComponent(`to:${user.email} subject:"Authentication delivery check"`)}`,
    );
    expect(response.ok).toBe(true);
    const captured = (await response.json()) as { messages: { ID: string }[] };
    expect(captured.messages.length).toBeGreaterThan(0);
  });
});
