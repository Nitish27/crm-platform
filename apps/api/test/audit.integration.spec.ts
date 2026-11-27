import { SettingsFixture } from './settings-fixture.js';
import { decryptMail } from '../src/mail/mail-crypto.js';
import request from 'supertest';
import type { Prisma } from '../src/generated/prisma/client.js';

describe('transactional, scoped and safe audit history', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());
  async function extraLogin(index: number) {
    const agent = request.agent(f.app.getHttpServer());
    const proof = await agent.get('/api/v1/auth/session');
    const result = await agent
      .post('/api/v1/auth/login')
      .set('Origin', f.config.WEB_ORIGIN)
      .set('X-CSRF-Token', proof.body.csrfToken)
      .send({ email: f.emails[index], password: f.password })
      .expect(200);
    return { agent, result };
  }
  it('records workspace creation once inside its transaction and does not duplicate idempotent replays', async () => {
    const rows = await f.db.auditLog.findMany({
      where: {
        organizationId: f.organizations[0]!,
        action: 'workspace.created',
      },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actorUserId: f.users[0],
      actorName: 'Settings tester',
      resourceType: 'workspace',
      resourceId: f.organizations[0],
      resourceLabel: 'Settings workspace 0',
    });
    const request = await f.db.organizationCreation.findUniqueOrThrow({
      where: { organizationId: f.organizations[0]! },
    });
    const organization = await f.db.organization.findUniqueOrThrow({
      where: { id: f.organizations[0]! },
    });
    const replay = await f.mutate(
      0,
      'organizations',
      {
        name: organization.name,
        slug: organization.slug,
        requestKey: request.requestKey,
      },
      'post',
    );
    expect(replay.status).toBe(201);
    expect(
      await f.db.auditLog.count({
        where: { organizationId: organization.id, action: 'workspace.created' },
      }),
    ).toBe(1);
    expect(JSON.stringify(rows)).not.toMatch(
      /passwordHash|tokenHash|csrfToken|@example\.test/,
    );
  });
  it('separates personal and workspace settings history, omits field values and ignores unchanged saves', async () => {
    await f.mutate(0, 'settings/profile', {
      name: 'Avery Rivers',
      revision: 0,
    });
    await f.mutate(0, 'settings/profile', {
      name: 'Avery Rivers',
      revision: 1,
    });
    await f.mutate(0, 'settings/preferences', {
      locale: 'en-GB',
      timeZone: 'Asia/Kolkata',
      teamNotifications: false,
      revision: 0,
    });
    await f.mutate(0, 'settings/preferences', {
      locale: 'en-GB',
      timeZone: 'Asia/Kolkata',
      teamNotifications: false,
      revision: 1,
    });
    await f.mutate(0, 'settings/appearance', {
      theme: 'dark',
      sidebarCollapsed: true,
      revision: 2,
    });
    const settings = (
      await (await f.agent()).get(`/api/v1/${f.path('settings')}`)
    ).body;
    const { id: _id, reviewedAt: _reviewed, ...input } = settings;
    void _id;
    void _reviewed;
    await f.mutate(0, f.path('settings'), input);
    await f.mutate(0, f.path('settings'), {
      ...input,
      name: 'Reviewed workspace',
      revision: 1,
    });
    await f.mutate(0, f.path('settings'), {
      ...input,
      name: 'Reviewed workspace',
      revision: 2,
    });
    const personal = await f.db.auditLog.findMany({
      where: {
        accountUserId: f.users[0]!,
        action: {
          in: ['profile.updated', 'preferences.updated', 'appearance.updated'],
        },
      },
    });
    expect(personal.map((row) => row.action).sort()).toEqual([
      'appearance.updated',
      'preferences.updated',
      'profile.updated',
    ]);
    expect(
      personal.every(
        (row) => row.organizationId === null && row.actorUserId === f.users[0],
      ),
    ).toBe(true);
    const workspace = await f.db.auditLog.findMany({
      where: {
        organizationId: f.organizations[0]!,
        action: { in: ['workspace.updated', 'workspace.settings_reviewed'] },
      },
    });
    expect(workspace.map((row) => row.action).sort()).toEqual([
      'workspace.settings_reviewed',
      'workspace.updated',
    ]);
    const metadata = JSON.stringify(
      [...personal, ...workspace].map((row) => row.metadata),
    );
    expect(metadata).not.toMatch(
      /Avery|Asia\/Kolkata|password|token|@example\.test/,
    );
    expect(metadata).toContain('timeZone');
  });
  it('records personal checklist skip/restore once without publishing it to workspace history', async () => {
    for (let attempt = 0; attempt < 2; attempt++)
      await f.mutate(0, f.path('onboarding/team'), {}, 'put');
    for (let attempt = 0; attempt < 2; attempt++)
      await f.mutate(0, f.path('onboarding/team'), {}, 'delete');
    const rows = await f.db.auditLog.findMany({
      where: {
        accountUserId: f.users[0]!,
        action: { in: ['onboarding.skipped', 'onboarding.restored'] },
      },
    });
    expect(rows.map((row) => row.action).sort()).toEqual([
      'onboarding.restored',
      'onboarding.skipped',
    ]);
    expect(
      rows.every(
        (row) =>
          row.organizationId === null && row.resourceId === f.organizations[0],
      ),
    ).toBe(true);
    expect(rows[0]?.metadata).toEqual({ fields: ['team'] });
  });
  it('records actual team changes once, retains deleted resource labels and omits idempotent replays', async () => {
    const created = await f.mutate(
      0,
      f.path('teams'),
      { name: 'Original team' },
      'post',
    );
    const id = created.body.team.id as string;
    await f.mutate(0, f.path(`teams/${id}`), { name: 'Original team' });
    await f.mutate(0, f.path(`teams/${id}`), {
      name: 'Renamed team',
      description: 'Changed description',
    });
    for (let attempt = 0; attempt < 2; attempt++)
      await f.mutate(
        0,
        f.path(`teams/${id}/members/${f.memberships[1]}`),
        {},
        'put',
      );
    for (let attempt = 0; attempt < 2; attempt++)
      await f.mutate(
        0,
        f.path(`teams/${id}/members/${f.memberships[1]}`),
        {},
        'delete',
      );
    await f.mutate(0, f.path(`teams/${id}`), {}, 'delete');
    const rows = await f.db.auditLog.findMany({
      where: { organizationId: f.organizations[0]!, resourceId: id },
    });
    expect(rows.map((row) => row.action).sort()).toEqual([
      'team.created',
      'team.deleted',
      'team.member_added',
      'team.member_removed',
      'team.updated',
    ]);
    expect(
      rows.find((row) => row.action === 'team.created')?.resourceLabel,
    ).toBe('Original team');
    expect(
      rows.find((row) => row.action === 'team.deleted')?.resourceLabel,
    ).toBe('Renamed team');
    expect(
      rows.find((row) => row.action === 'team.member_added')?.resourceLabel,
    ).toContain('Settings tester');
    expect(await f.db.team.count({ where: { id } })).toBe(0);
    expect(JSON.stringify(rows)).not.toMatch(
      /@example\.test|passwordHash|tokenHash/,
    );
  });
  it('records eligible member role/removal changes but no denied or unchanged ownership operations', async () => {
    expect(
      (
        await f.mutate(1, f.path(`members/${f.memberships[1]}`), {
          roleId: f.roles.get('OWNER'),
        })
      ).status,
    ).toBe(403);
    for (let attempt = 0; attempt < 2; attempt++)
      expect(
        (
          await f.mutate(0, f.path(`members/${f.memberships[1]}`), {
            roleId: f.roles.get('MANAGER'),
          })
        ).status,
      ).toBe(200);
    expect(
      (await f.mutate(0, f.path(`members/${f.memberships[0]}`), {}, 'delete'))
        .status,
    ).toBe(409);
    expect(
      (await f.mutate(0, f.path(`members/${f.memberships[1]}`), {}, 'delete'))
        .status,
    ).toBe(200);
    const rows = await f.db.auditLog.findMany({
      where: {
        organizationId: f.organizations[0]!,
        action: { in: ['member.role_changed', 'member.removed'] },
      },
    });
    expect(rows.map((row) => row.action).sort()).toEqual([
      'member.removed',
      'member.role_changed',
    ]);
    expect(
      rows.find((row) => row.action === 'member.role_changed')?.metadata,
    ).toEqual({ fromRole: 'MEMBER', toRole: 'MANAGER' });
    expect(
      rows.every(
        (row) =>
          row.resourceId === f.memberships[1] &&
          row.resourceLabel === 'Settings tester',
      ),
    ).toBe(true);
    expect(JSON.stringify(rows)).not.toContain(f.emails[1]);
  });
  it('audits invitation issue, resend, acceptance and revocation without credentials or recipient emails', async () => {
    expect(
      (
        await f.mutate(
          0,
          f.path('invitations'),
          { email: f.emails[2], roleId: f.roles.get('VIEWER') },
          'post',
        )
      ).status,
    ).toBe(201);
    const invitation = await f.db.invitation.findFirstOrThrow({
      where: { organizationId: f.organizations[0]!, email: f.emails[2]! },
    });
    expect(
      (
        await f.mutate(
          0,
          f.path(`invitations/${invitation.id}/resend`),
          {},
          'post',
        )
      ).status,
    ).toBe(200);
    const job = await f.db.mailDelivery.findFirstOrThrow({
      where: { invitationId: invitation.id, payload: { not: null } },
    });
    const token = decryptMail(f.config.AUTH_SECRET, job.payload!).text.match(
      /#token=([a-f0-9]{64})/,
    )![1]!;
    expect(
      (await f.mutate(2, 'invitations/accept', { token }, 'post')).status,
    ).toBe(200);
    expect(
      (await f.mutate(2, 'invitations/accept', { token }, 'post')).status,
    ).toBe(400);
    const otherEmail = `outside-${f.organizations[0]}@example.test`;
    await f.mutate(
      0,
      f.path('invitations'),
      { email: otherEmail, roleId: f.roles.get('MEMBER') },
      'post',
    );
    const other = await f.db.invitation.findFirstOrThrow({
      where: { organizationId: f.organizations[0]!, email: otherEmail },
    });
    for (let attempt = 0; attempt < 2; attempt++)
      expect(
        (
          await f.mutate(
            0,
            f.path(`invitations/${other.id}/revoke`),
            {},
            'post',
          )
        ).status,
      ).toBe(200);
    const rows = await f.db.auditLog.findMany({
      where: {
        organizationId: f.organizations[0]!,
        action: { startsWith: 'invitation.' },
      },
    });
    expect(rows.map((row) => row.action).sort()).toEqual([
      'invitation.accepted',
      'invitation.created',
      'invitation.created',
      'invitation.resent',
      'invitation.revoked',
    ]);
    expect(
      rows.find((row) => row.action === 'invitation.accepted'),
    ).toMatchObject({
      actorUserId: f.users[2],
      metadata: { toRole: 'VIEWER' },
    });
    const serialized = JSON.stringify(rows);
    for (const privateValue of [
      token,
      invitation.tokenHash,
      f.emails[2]!,
      otherEmail,
    ])
      expect(serialized).not.toContain(privateValue);
  });
  it('keeps login, logout and session revocation events private to the account and excludes credentials', async () => {
    await f.agent(1);
    const second = await extraLogin(1);
    expect(
      (
        await f.mutate(
          1,
          'auth/sessions/revoke-others',
          { password: f.password },
          'post',
        )
      ).status,
    ).toBe(200);
    const third = await extraLogin(1);
    expect(
      (
        await f.mutate(
          1,
          `auth/sessions/${third.result.body.session.id}`,
          {},
          'delete',
        )
      ).status,
    ).toBe(200);
    expect((await f.mutate(1, 'auth/logout', {}, 'post')).status).toBe(200);
    expect((await f.mutate(1, 'auth/logout', {}, 'post')).status).toBe(200);
    const rows = await f.db.auditLog.findMany({
      where: { accountUserId: f.users[1]!, action: { startsWith: 'session.' } },
    });
    expect(rows.map((row) => row.action).sort()).toEqual([
      'session.created',
      'session.created',
      'session.created',
      'session.ended',
      'session.others_revoked',
      'session.revoked',
    ]);
    expect(
      rows.find((row) => row.action === 'session.others_revoked')?.metadata,
    ).toEqual({ count: 1 });
    expect(
      rows.every(
        (row) => row.organizationId === null && row.actorUserId === f.users[1],
      ),
    ).toBe(true);
    const serialized = JSON.stringify(rows);
    for (const value of [
      f.password,
      f.hash,
      second.result.body.csrfToken as string,
    ])
      expect(serialized).not.toContain(value);
  });
  it('audits successful registration, verification and password reset without exposing email credentials', async () => {
    const email = `credential-${f.organizations[0]}@example.test`;
    const input = { email, name: 'New audit account', password: f.password };
    expect((await f.mutate(0, 'auth/register', input, 'post')).status).toBe(
      202,
    );
    const user = await f.db.user.findUniqueOrThrow({ where: { email } });
    f.users.push(user.id);
    f.emails.push(email);
    expect((await f.mutate(0, 'auth/register', input, 'post')).status).toBe(
      202,
    );
    const verification = await f.db.mailDelivery.findFirstOrThrow({
      where: { userId: user.id, kind: 'verify', payload: { not: null } },
    });
    const verifyToken = decryptMail(
      f.config.AUTH_SECRET,
      verification.payload!,
    ).text.match(/#token=([a-f0-9]{64})/)![1]!;
    expect(
      (await f.mutate(0, 'auth/verify-email', { token: verifyToken }, 'post'))
        .status,
    ).toBe(200);
    expect(
      (await f.mutate(0, 'auth/verify-email', { token: verifyToken }, 'post'))
        .status,
    ).toBe(400);
    const signed = await extraLogin(3);
    expect(
      (await f.mutate(0, 'auth/forgot-password', { email }, 'post')).status,
    ).toBe(202);
    const recovery = await f.db.mailDelivery.findFirstOrThrow({
      where: { userId: user.id, kind: 'reset', payload: { not: null } },
    });
    const resetToken = decryptMail(
      f.config.AUTH_SECRET,
      recovery.payload!,
    ).text.match(/#token=([a-f0-9]{64})/)![1]!;
    const password = 'a new audit security passphrase';
    expect(
      (
        await f.mutate(
          0,
          'auth/reset-password',
          { token: resetToken, password },
          'post',
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await f.mutate(
          0,
          'auth/reset-password',
          { token: resetToken, password },
          'post',
        )
      ).status,
    ).toBe(400);
    expect(
      (await signed.agent.get('/api/v1/auth/session')).body.user,
    ).toBeNull();
    const rows = await f.db.auditLog.findMany({
      where: { accountUserId: user.id, action: { startsWith: 'account.' } },
    });
    expect(rows.map((row) => row.action).sort()).toEqual([
      'account.email_verified',
      'account.password_reset',
      'account.registered',
    ]);
    const serialized = JSON.stringify(rows);
    const changed = await f.db.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    for (const value of [
      verifyToken,
      resetToken,
      f.password,
      password,
      changed.passwordHash,
      email,
    ])
      expect(serialized).not.toContain(value);
  });
  it('rolls back business changes and generated notifications when audit persistence fails', async () => {
    const created = await f.mutate(
      0,
      f.path('teams'),
      { name: 'Rollback team' },
      'post',
    );
    const teamId = created.body.team.id as string;
    type Run = <T>(
      action: (tx: Prisma.TransactionClient) => Promise<T>,
    ) => Promise<T>;
    const saved = f.db.$transaction;
    const original = f.db.$transaction.bind(f.db) as Run;
    const failing: Run = (action) =>
      original((tx) =>
        action(
          new Proxy(tx, {
            get(target, key, receiver) {
              if (key !== 'auditLog') return Reflect.get(target, key, receiver);
              return new Proxy(tx.auditLog, {
                get(model, field, modelReceiver) {
                  if (field === 'create')
                    return () =>
                      Promise.reject(
                        new Error('Audit persistence unavailable'),
                      );
                  return Reflect.get(model, field, modelReceiver);
                },
              });
            },
          }),
        ),
      );
    f.db.$transaction = failing as typeof f.db.$transaction;
    try {
      const assignment = await f.mutate(
        0,
        f.path(`teams/${teamId}/members/${f.memberships[1]}`),
        {},
        'put',
      );
      expect(assignment.status).toBe(500);
      expect(JSON.stringify(assignment.body)).not.toContain(
        'Audit persistence',
      );
      expect(
        (
          await f.mutate(0, 'settings/profile', {
            name: 'Never committed',
            revision: 0,
          })
        ).status,
      ).toBe(500);
    } finally {
      f.db.$transaction = saved;
    }
    expect(await f.db.teamMembership.count({ where: { teamId } })).toBe(0);
    expect(await f.db.notification.count({ where: { teamId } })).toBe(0);
    expect(
      await f.db.auditLog.count({
        where: {
          organizationId: f.organizations[0]!,
          action: 'team.member_added',
        },
      }),
    ).toBe(0);
    expect(
      (await f.db.user.findUniqueOrThrow({ where: { id: f.users[0]! } })).name,
    ).toBe('Settings tester');
  });
  it('enforces exactly one audit scope at the database boundary', async () => {
    const base = {
      actorUserId: f.users[0]!,
      action: 'workspace.created',
      resourceType: 'workspace',
      resourceId: f.organizations[0]!,
    };
    await expect(f.db.auditLog.create({ data: base })).rejects.toThrow();
    await expect(
      f.db.auditLog.create({
        data: {
          ...base,
          organizationId: f.organizations[0]!,
          accountUserId: f.users[0]!,
        },
      }),
    ).rejects.toThrow();
  });
});
