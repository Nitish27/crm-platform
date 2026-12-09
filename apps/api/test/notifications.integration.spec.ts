import { SettingsFixture } from './settings-fixture.js';

describe('real in-app team assignment notifications', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());
  it('creates one recipient-owned notification for a new assignment and acknowledges it idempotently', async () => {
    const created = await f.mutate(
      0,
      f.path('teams'),
      { name: 'Customer experience' },
      'post',
    );
    expect(created.status).toBe(201);
    const teamId = created.body.team.id as string;
    const path = f.path(`teams/${teamId}/members/${f.memberships[1]}`);
    expect((await f.mutate(0, path, {}, 'put')).status).toBe(200);
    expect((await f.mutate(0, path, {}, 'put')).status).toBe(200);
    const recipient = await f.agent(1);
    const inbox = await recipient
      .get('/api/v1/settings/notifications')
      .expect(200);
    expect(inbox.body.total).toBe(1);
    expect(inbox.body.unreadCount).toBe(1);
    expect(inbox.body.notifications[0]).toMatchObject({
      teamId,
      teamName: 'Customer experience',
      organizationId: f.organizations[0],
      readAt: null,
    });
    const id = inbox.body.notifications[0].id as string;
    expect(
      (await f.mutate(0, `settings/notifications/${id}/read`, {}, 'post'))
        .status,
    ).toBe(404);
    for (let attempt = 0; attempt < 2; attempt++)
      expect(
        (await f.mutate(1, `settings/notifications/${id}/read`, {}, 'post'))
          .status,
      ).toBe(200);
    const acknowledged = await recipient
      .get('/api/v1/settings/notifications')
      .expect(200);
    expect(acknowledged.body.unreadCount).toBe(0);
    expect(acknowledged.body.notifications[0].readAt).toEqual(
      expect.any(String),
    );
  });
  it('honors the recipient preference for future alerts while retaining existing notifications', async () => {
    const created = await f.mutate(
      0,
      f.path('teams'),
      { name: 'First team' },
      'post',
    );
    const firstId = created.body.team.id as string;
    await f.mutate(
      0,
      f.path(`teams/${firstId}/members/${f.memberships[1]}`),
      {},
      'put',
    );
    expect(
      (
        await f.mutate(1, 'settings/preferences', {
          locale: 'en',
          timeZone: 'UTC',
          teamNotifications: false,
          revision: 0,
        })
      ).status,
    ).toBe(200);
    const second = await f.mutate(
      0,
      f.path('teams'),
      { name: 'Second team' },
      'post',
    );
    await f.mutate(
      0,
      f.path(`teams/${second.body.team.id}/members/${f.memberships[1]}`),
      {},
      'put',
    );
    const inbox = await (
      await f.agent(1)
    )
      .get('/api/v1/settings/notifications')
      .expect(200);
    expect(inbox.body.notifications).toHaveLength(1);
    expect(inbox.body.notifications[0].teamId).toBe(firstId);
    expect(
      (
        await (
          await f.agent()
        ).get(`/api/v1/${f.path(`teams/${second.body.team.id}/members`)}`)
      ).body.total,
    ).toBe(1);
  });
  it('bounds searched cursor pages, refuses foreign cursors and enforces recipient/team tenant constraints', async () => {
    const recipient = await f.agent(1);
    const ids: string[] = [];
    for (const name of ['Sales one', 'Sales two']) {
      const team = await f.mutate(0, f.path('teams'), { name }, 'post');
      ids.push(team.body.team.id as string);
      await f.mutate(
        0,
        f.path(`teams/${team.body.team.id}/members/${f.memberships[1]}`),
        {},
        'put',
      );
    }
    const first = await recipient
      .get('/api/v1/settings/notifications?limit=1&q=Sales')
      .expect(200);
    expect(first.body.total).toBe(2);
    expect(first.body.notifications).toHaveLength(1);
    const next = await recipient
      .get(
        `/api/v1/settings/notifications?limit=1&q=Sales&cursor=${first.body.nextCursor}`,
      )
      .expect(200);
    expect(next.body.notifications[0].id).not.toBe(
      first.body.notifications[0].id,
    );
    await (
      await f.agent()
    )
      .get(`/api/v1/settings/notifications?cursor=${first.body.nextCursor}`)
      .expect(400);
    await recipient
      .get(
        `/api/v1/settings/notifications?q=absent&cursor=${first.body.nextCursor}`,
      )
      .expect(400);
    await expect(
      f.db.notification.create({
        data: {
          userId: f.users[2]!,
          organizationId: f.organizations[0]!,
          recipientMembershipId: f.memberships[1]!,
          teamId: ids[0]!,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await f.mutate(0, f.path(`teams/${ids[0]}`), {}, 'delete');
    expect(
      (await recipient.get('/api/v1/settings/notifications')).body.total,
    ).toBe(1);
  });
  it('revalidates current teams.read and membership and does not extend idle time during notification refresh', async () => {
    const team = await f.mutate(
      0,
      f.path('teams'),
      { name: 'Protected team' },
      'post',
    );
    await f.mutate(
      0,
      f.path(`teams/${team.body.team.id}/members/${f.memberships[1]}`),
      {},
      'put',
    );
    const agent = await f.agent(1);
    const session = (await agent.get('/api/v1/auth/session')).body.session;
    const before = new Date(Date.now() - 10 * 60_000);
    await f.db.session.update({
      where: { id: session.id as string },
      data: { lastSeenAt: before },
    });
    const inbox = await agent.get('/api/v1/settings/notifications').expect(200);
    expect(
      (
        await f.db.session.findUniqueOrThrow({
          where: { id: session.id as string },
        })
      ).lastSeenAt,
    ).toEqual(before);
    const grant = await f.db.rolePermission.findFirstOrThrow({
      where: {
        roleId: f.roles.get('MEMBER')!,
        permission: { key: 'teams.read' },
      },
    });
    await f.db.rolePermission.delete({
      where: { organizationId_roleId_permissionId: grant },
    });
    expect((await agent.get('/api/v1/settings/notifications')).body.total).toBe(
      0,
    );
    expect(
      (
        await f.mutate(
          1,
          `settings/notifications/${inbox.body.notifications[0].id}/read`,
          {},
          'post',
        )
      ).status,
    ).toBe(404);
    await f.db.rolePermission.create({ data: grant });
    await f.mutate(0, f.path(`members/${f.memberships[1]}`), {}, 'delete');
    expect((await agent.get('/api/v1/settings/notifications')).body.total).toBe(
      0,
    );
    expect(
      await f.db.notification.count({ where: { userId: f.users[1]! } }),
    ).toBe(0);
  });
});
