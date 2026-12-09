import { SettingsFixture } from './settings-fixture.js';
import request from 'supertest';
import { AccountSettingsService } from '../src/settings/account-settings.service.js';
import { WorkspaceSettingsService } from '../src/settings/workspace-settings.service.js';

describe('personal and workspace settings HTTP boundary', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());
  it('returns account-owned defaults and saves a validated profile without changing identity', async () => {
    const agent = await f.agent();
    const initial = await agent.get('/api/v1/settings/account').expect(200);
    expect(initial.headers['cache-control']).toBe('no-store');
    expect(initial.body.profile).toMatchObject({
      name: 'Settings tester',
      email: f.emails[0],
      revision: 0,
    });
    expect(initial.body.preferences).toMatchObject({
      locale: 'en',
      timeZone: 'UTC',
      theme: 'system',
      sidebarCollapsed: false,
      teamNotifications: true,
      revision: 0,
    });
    const saved = await f.mutate(0, 'settings/profile', {
      name: '  Avery Rivers  ',
      revision: 0,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.profile).toMatchObject({
      name: 'Avery Rivers',
      email: f.emails[0],
      revision: 1,
    });
    const other = await (
      await f.agent(1)
    )
      .get('/api/v1/settings/account')
      .expect(200);
    expect(other.body.profile.name).toBe('Settings tester');
    const session = await agent.get('/api/v1/auth/session').expect(200);
    expect(session.body.user.name).toBe('Avery Rivers');
    expect(JSON.stringify(saved.body)).not.toMatch(
      /passwordHash|tokenHash|csrfToken/,
    );
  });
  it('persists real formatting and notification preferences with a review timestamp and safe revision', async () => {
    const saved = await f.mutate(0, 'settings/preferences', {
      locale: 'en-GB',
      timeZone: 'Asia/Kolkata',
      teamNotifications: false,
      revision: 0,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.preferences).toMatchObject({
      locale: 'en-GB',
      timeZone: 'Asia/Kolkata',
      teamNotifications: false,
      revision: 1,
    });
    expect(saved.body.preferences.reviewedAt).toEqual(expect.any(String));
    const read = await (
      await f.agent()
    )
      .get('/api/v1/settings/account')
      .expect(200);
    expect(read.body.preferences).toEqual(saved.body.preferences);
    expect(
      (await (await f.agent(1)).get('/api/v1/settings/account')).body
        .preferences.timeZone,
    ).toBe('UTC');
  });
  it('saves account appearance defaults explicitly and retains unrelated personal preferences', async () => {
    const first = await f.mutate(0, 'settings/preferences', {
      locale: 'en-GB',
      timeZone: 'Europe/London',
      teamNotifications: false,
      revision: 0,
    });
    expect(first.status).toBe(200);
    const saved = await f.mutate(0, 'settings/appearance', {
      theme: 'dark',
      sidebarCollapsed: true,
      revision: 1,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.preferences).toMatchObject({
      theme: 'dark',
      sidebarCollapsed: true,
      locale: 'en-GB',
      timeZone: 'Europe/London',
      teamNotifications: false,
      revision: 2,
    });
    expect(saved.body.preferences.appearanceSavedAt).toEqual(
      expect.any(String),
    );
    expect(
      (await (await f.agent(1)).get('/api/v1/settings/account')).body
        .preferences.theme,
    ).toBe('system');
  });
  it('allows only authorized workspace General edits and returns current scoped settings', async () => {
    const agent = await f.agent();
    const initial = await agent
      .get(`/api/v1/${f.path('settings')}`)
      .expect(200);
    expect(initial.body).toMatchObject({
      name: 'Settings workspace 0',
      timeZone: 'UTC',
      defaultLocale: 'en',
      revision: 0,
      reviewedAt: null,
    });
    const input = {
      name: 'Renamed workspace',
      slug: `renamed-${f.organizations[0]}`,
      timeZone: 'America/New_York',
      defaultLocale: 'en-US',
      revision: 0,
    };
    const denied = await f.mutate(1, f.path('settings'), input);
    expect(denied.status).toBe(403);
    const foreign = await f.mutate(
      0,
      f.path('settings', f.organizations[1]),
      input,
    );
    expect(foreign.status).toBe(404);
    const saved = await f.mutate(0, f.path('settings'), input);
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ ...input, revision: 1 });
    expect(saved.body.reviewedAt).toEqual(expect.any(String));
    expect(
      (await (await f.agent(1)).get(`/api/v1/${f.path('settings')}`)).body.name,
    ).toBe('Renamed workspace');
    const view = await agent
      .get(`/api/v1/organizations/${f.organizations[0]}`)
      .expect(200);
    expect(view.body).toMatchObject({
      name: 'Renamed workspace',
      timeZone: 'America/New_York',
      defaultLocale: 'en-US',
    });
  });
  it('requires verified authentication and exact Origin/session CSRF on the settings prefix', async () => {
    await request(f.app.getHttpServer())
      .get('/api/v1/settings/account')
      .expect(401);
    const agent = await f.agent();
    const proof = await agent.get('/api/v1/auth/session');
    for (const headers of [
      { Origin: f.config.WEB_ORIGIN },
      {
        Origin: 'https://foreign.example',
        'X-CSRF-Token': proof.body.csrfToken as string,
      },
      { Origin: f.config.WEB_ORIGIN, 'X-CSRF-Token': 'forged' },
    ]) {
      const denied = await agent
        .patch('/api/v1/settings/profile')
        .set(headers)
        .send({ name: 'Denied', revision: 0 });
      expect(denied.status).toBe(403);
      expect(denied.headers['cache-control']).toBe('no-store');
    }
    expect(
      (await f.db.user.findUniqueOrThrow({ where: { id: f.users[0]! } })).name,
    ).toBe('Settings tester');
  });
  it('rejects injected identity, unsupported preferences and malformed workspace fields', async () => {
    for (const input of [
      { name: 'Injected', revision: 0, userId: f.users[1] },
      { name: 'Injected', revision: 0, email: f.emails[1] },
      { name: 'Injected', revision: 0, role: 'OWNER' },
      { name: '\n', revision: 0 },
      { name: 'Name', revision: -1 },
    ])
      expect((await f.mutate(0, 'settings/profile', input)).status).toBe(400);
    for (const input of [
      {
        locale: 'unsupported',
        timeZone: 'UTC',
        teamNotifications: true,
        revision: 0,
      },
      {
        locale: 'en',
        timeZone: 'not/a/timezone',
        teamNotifications: true,
        revision: 0,
      },
      {
        locale: 'en',
        timeZone: 'UTC',
        teamNotifications: 'false',
        revision: 0,
      },
    ])
      expect((await f.mutate(0, 'settings/preferences', input)).status).toBe(
        400,
      );
    const current = (
      await (await f.agent()).get(`/api/v1/${f.path('settings')}`)
    ).body;
    for (const extra of [
      { roleId: f.roles.get('OWNER') },
      { organizationId: f.organizations[1] },
      { name: '' },
      { slug: 'settings' },
    ]) {
      const { id: _id, reviewedAt: _reviewed, ...input } = current;
      void _id;
      void _reviewed;
      expect(
        (await f.mutate(0, f.path('settings'), { ...input, ...extra })).status,
      ).toBe(400);
    }
  });
  it('serializes concurrent profile saves and protects shared preference revisions across categories', async () => {
    const profile = await Promise.all([
      f.mutate(0, 'settings/profile', { name: 'First name', revision: 0 }),
      f.mutate(0, 'settings/profile', { name: 'Second name', revision: 0 }),
    ]);
    expect(profile.map((row) => row.status).sort()).toEqual([200, 409]);
    const preference = await Promise.all([
      f.mutate(0, 'settings/appearance', {
        theme: 'dark',
        sidebarCollapsed: true,
        revision: 0,
      }),
      f.mutate(0, 'settings/preferences', {
        locale: 'en-GB',
        timeZone: 'Asia/Kolkata',
        teamNotifications: false,
        revision: 0,
      }),
    ]);
    expect(preference.map((row) => row.status).sort()).toEqual([200, 409]);
    expect(preference.find((row) => row.status === 409)?.body.code).toBe(
      'SETTINGS_CONFLICT',
    );
    const current = (await (await f.agent()).get('/api/v1/settings/account'))
      .body;
    expect(current.profile.revision).toBe(1);
    expect(current.preferences.revision).toBe(1);
  });
  it('protects concurrent General saves, safely reports slug conflicts and permits Admin settings grants', async () => {
    await f.db.organizationMembership.update({
      where: { id: f.memberships[1]! },
      data: { roleId: f.roles.get('ADMIN')! },
    });
    const input = {
      name: 'New name',
      slug: `general-${f.organizations[0]}`,
      timeZone: 'UTC',
      defaultLocale: 'en',
      revision: 0,
    };
    const responses = await Promise.all([
      f.mutate(0, f.path('settings'), input),
      f.mutate(1, f.path('settings'), { ...input, name: 'Admin change' }),
    ]);
    expect(responses.map((row) => row.status).sort()).toEqual([200, 409]);
    const taken = await f.db.organization.findUniqueOrThrow({
      where: { id: f.organizations[1]! },
    });
    const collision = await f.mutate(0, f.path('settings'), {
      ...input,
      slug: taken.slug,
      revision: 1,
    });
    expect(collision.status).toBe(409);
    expect(collision.body.code).toBe('SLUG_UNAVAILABLE');
    expect(collision.body.fields.slug).toEqual(expect.any(String));
    expect(JSON.stringify(collision.body)).not.toContain(f.emails[2]);
    expect(
      (
        await f.db.organizationSetting.findUniqueOrThrow({
          where: { organizationId: f.organizations[0]! },
        })
      ).revision,
    ).toBe(1);
  });
  it('rechecks revoked permissions and inactive sessions inside settings transactions', async () => {
    const snapshot = (await (await f.agent()).get('/api/v1/auth/session')).body;
    const account = {
      id: snapshot.session.id as string,
      userId: f.users[0]!,
      activeOrganizationId: f.organizations[0]!,
      user: snapshot.user,
      expiresAt: new Date(snapshot.session.expiresAt as string),
    };
    const grant = await f.db.rolePermission.findFirstOrThrow({
      where: {
        roleId: f.roles.get('OWNER')!,
        permission: { key: 'organization.update' },
      },
    });
    await f.db.rolePermission.delete({
      where: {
        organizationId_roleId_permissionId: {
          organizationId: grant.organizationId,
          roleId: grant.roleId,
          permissionId: grant.permissionId,
        },
      },
    });
    const input = {
      name: 'Forbidden',
      slug: `forbidden-${f.organizations[0]}`,
      timeZone: 'UTC',
      defaultLocale: 'en' as const,
      revision: 0,
    };
    await expect(
      f.app.get(WorkspaceSettingsService).update(
        {
          account,
          tenant: {
            organizationId: f.organizations[0]!,
            membershipId: f.memberships[0]!,
            userId: f.users[0]!,
          },
        },
        input,
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await f.db.session.update({
      where: { id: account.id },
      data: { revokedAt: new Date() },
    });
    await expect(
      f.app
        .get(AccountSettingsService)
        .profile(account, { name: 'Forbidden', revision: 0 }),
    ).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    expect(
      (await f.db.user.findUniqueOrThrow({ where: { id: account.userId } }))
        .profileRevision,
    ).toBe(0);
  });
  it('returns actionable safe field errors for the new settings inputs', async () => {
    const invalid = await f.mutate(0, 'settings/preferences', {
      locale: 'unsupported',
      timeZone: 'UTC',
      teamNotifications: true,
      revision: -1,
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body.fields.locale).toEqual(expect.any(String));
    expect(invalid.body.fields.revision).toEqual(expect.any(String));
    expect(JSON.stringify(invalid.body)).not.toContain('unsupported');
  });
  it('does not keep idle sessions alive while account defaults load passively', async () => {
    const agent = await f.agent();
    const session = (await agent.get('/api/v1/auth/session')).body.session;
    const before = new Date(Date.now() - 10 * 60_000);
    await f.db.session.update({
      where: { id: session.id as string },
      data: { lastSeenAt: before },
    });
    await agent.get('/api/v1/settings/account').expect(200);
    expect(
      (
        await f.db.session.findUniqueOrThrow({
          where: { id: session.id as string },
        })
      ).lastSeenAt,
    ).toEqual(before);
  });
});
