import { SettingsFixture } from './settings-fixture.js';
import { AuditRepository } from '../src/audit/audit.repository.js';

describe('permission-scoped audit history and home activity', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());
  it('includes at most five real recent events on home only with a current audit grant', async () => {
    for (let n = 0; n < 6; n++)
      await f.mutate(
        0,
        f.path('teams'),
        { name: `Home activity ${n}` },
        'post',
      );
    const owner = await f.agent();
    const home = await owner.get(`/api/v1/${f.path('home')}`).expect(200);
    expect(home.body.activityAvailable).toBe(true);
    expect(home.body.activity).toHaveLength(5);
    expect(home.body.activity[0]).toMatchObject({
      action: 'team.created',
      actionLabel: 'Team created',
    });
    expect(
      home.body.activity.every((row: { resource: { label: string } }) =>
        row.resource.label.startsWith('Home activity'),
      ),
    ).toBe(true);
    const member = await (
      await f.agent(1)
    )
      .get(`/api/v1/${f.path('home')}`)
      .expect(200);
    expect(member.body.activityAvailable).toBe(false);
    expect(member.body.activity).toEqual([]);
    const grant = await f.db.rolePermission.findFirstOrThrow({
      where: {
        roleId: f.roles.get('OWNER')!,
        permission: { key: 'audit.read' },
      },
    });
    await f.db.rolePermission.delete({
      where: { organizationId_roleId_permissionId: grant },
    });
    const revoked = await owner.get(`/api/v1/${f.path('home')}`).expect(200);
    expect(revoked.body.activityAvailable).toBe(false);
    expect(revoked.body.activity).toEqual([]);
  });
  it('serves real workspace history only to current audit readers and keeps personal history account-owned', async () => {
    const owner = await f.agent();
    const history = await owner.get(`/api/v1/${f.path('audit')}`).expect(200);
    expect(history.headers['cache-control']).toBe('no-store');
    expect(history.body.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: 'workspace.created',
          actionLabel: 'Workspace created',
          actor: expect.objectContaining({ name: 'Settings tester' }),
          resource: expect.objectContaining({ label: 'Settings workspace 0' }),
        }),
      ]),
    );
    await (await f.agent(1)).get(`/api/v1/${f.path('audit')}`).expect(403);
    await owner
      .get(`/api/v1/${f.path('audit', f.organizations[1])}`)
      .expect(404);
    await f.db.organizationMembership.update({
      where: { id: f.memberships[1]! },
      data: { roleId: f.roles.get('ADMIN')! },
    });
    await (await f.agent(1)).get(`/api/v1/${f.path('audit')}`).expect(200);
    await f.mutate(0, 'settings/profile', {
      name: 'Account-only change',
      revision: 0,
    });
    const personal = await owner.get('/api/v1/settings/activity').expect(200);
    expect(
      personal.body.events.some(
        (row: { action: string }) => row.action === 'profile.updated',
      ),
    ).toBe(true);
    const other = await (
      await f.agent(1)
    )
      .get('/api/v1/settings/activity')
      .expect(200);
    expect(
      other.body.events.some(
        (row: { action: string }) => row.action === 'profile.updated',
      ),
    ).toBe(false);
    const refreshed = await owner.get(`/api/v1/${f.path('audit')}`).expect(200);
    expect(
      refreshed.body.events.some(
        (row: { action: string }) => row.action === 'profile.updated',
      ),
    ).toBe(false);
    expect(JSON.stringify(history.body)).not.toMatch(
      /passwordHash|tokenHash|csrfToken|@example\.test/,
    );
  });
  it('bounds descending pages and binds cursors to tenant, account, search and date filters', async () => {
    for (const name of ['Signals one', 'Signals two', 'Other team'])
      await f.mutate(0, f.path('teams'), { name }, 'post');
    await f.db.auditLog.updateMany({
      where: { organizationId: f.organizations[0]!, action: 'team.created' },
      data: { createdAt: new Date('2026-01-02T12:00:00Z') },
    });
    const agent = await f.agent();
    const filter =
      'q=Signals&action=team.created&from=2026-01-02T00%3A00%3A00Z&to=2026-01-03T00%3A00%3A00Z&limit=1';
    const first = await agent
      .get(`/api/v1/${f.path('audit')}?${filter}`)
      .expect(200);
    expect(first.body.total).toBe(2);
    expect(first.body.events).toHaveLength(1);
    const next = await agent
      .get(
        `/api/v1/${f.path('audit')}?${filter}&cursor=${first.body.nextCursor}`,
      )
      .expect(200);
    expect(next.body.events[0].id).not.toBe(first.body.events[0].id);
    expect(next.body.nextCursor).toBeNull();
    await agent
      .get(
        `/api/v1/${f.path('audit')}?q=absent&cursor=${first.body.nextCursor}`,
      )
      .expect(400);
    const foreign = await f.db.auditLog.findFirstOrThrow({
      where: { organizationId: f.organizations[1]! },
    });
    await agent
      .get(`/api/v1/${f.path('audit')}?cursor=${foreign.id}`)
      .expect(400);
    const labels = await agent
      .get(`/api/v1/${f.path('audit')}?q=Team%20created`)
      .expect(200);
    expect(labels.body.total).toBe(3);
    const personal = await f.db.auditLog.findFirstOrThrow({
      where: { accountUserId: f.users[0]! },
    });
    await (
      await f.agent(1)
    )
      .get(`/api/v1/settings/activity?cursor=${personal.id}`)
      .expect(400);
  });
  it('preserves actor snapshots, sanitizes legacy metadata and rechecks revoked grants in the repository', async () => {
    const created = await f.mutate(
      0,
      f.path('teams'),
      { name: 'Safe resource' },
      'post',
    );
    const row = await f.db.auditLog.findFirstOrThrow({
      where: {
        organizationId: f.organizations[0]!,
        resourceId: created.body.team.id as string,
      },
    });
    await f.db.auditLog.update({
      where: { id: row.id },
      data: {
        metadata: {
          fields: ['name'],
          token: 'must-not-leak',
          passwordHash: 'private-hash',
        },
      },
    });
    await f.db.user.update({
      where: { id: f.users[0]! },
      data: { name: 'Current display name' },
    });
    const history = await (
      await f.agent()
    )
      .get(`/api/v1/${f.path('audit')}?q=Safe%20resource`)
      .expect(200);
    expect(history.body.events[0].actor.name).toBe('Settings tester');
    expect(history.body.events[0].details).toEqual([]);
    expect(JSON.stringify(history.body)).not.toMatch(
      /must-not-leak|private-hash|passwordHash/,
    );
    const grant = await f.db.rolePermission.findFirstOrThrow({
      where: {
        roleId: f.roles.get('OWNER')!,
        permission: { key: 'audit.read' },
      },
    });
    await f.db.rolePermission.delete({
      where: { organizationId_roleId_permissionId: grant },
    });
    await (await f.agent()).get(`/api/v1/${f.path('audit')}`).expect(403);
    await expect(
      f.app
        .get(AuditRepository)
        .workspace(
          {
            organizationId: f.organizations[0]!,
            membershipId: f.memberships[0]!,
            userId: f.users[0]!,
          },
          { q: '', limit: 20 },
        ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
  it('rejects invalid filters with useful field feedback and no caller-supplied account scope', async () => {
    const agent = await f.agent();
    const invalid = await agent
      .get(`/api/v1/${f.path('audit')}?action=not-real&from=invalid&limit=51`)
      .expect(400);
    expect(invalid.body.fields.action).toEqual(expect.any(String));
    expect(invalid.body.fields.from).toEqual(expect.any(String));
    expect(invalid.body.fields.limit).toEqual(expect.any(String));
    await agent
      .get(
        '/api/v1/settings/activity?accountUserId=12345678-1234-1234-1234-123456789abc',
      )
      .expect(400);
    const range = await agent
      .get(
        `/api/v1/${f.path('audit')}?from=2026-02-01T00%3A00%3A00Z&to=2026-01-01T00%3A00%3A00Z`,
      )
      .expect(400);
    expect(range.body.fields.from).toEqual(expect.any(String));
  });
});
