import { SettingsFixture } from './settings-fixture.js';
import { HomeService } from '../src/settings/home.service.js';

describe('real workspace home and personal onboarding checklist', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());
  it('derives actual home data and persists optional-step skip/restore only for the current membership', async () => {
    const agent = await f.agent();
    const home = await agent.get(`/api/v1/${f.path('home')}`).expect(200);
    expect(home.body).toMatchObject({
      organizationId: f.organizations[0],
      memberCount: 2,
      teamCount: 0,
    });
    expect(home.body.people).toHaveLength(2);
    const step = (body: typeof home.body, key: string) =>
      body.checklist.find((row: { key: string }) => row.key === key);
    expect(step(home.body, 'verified').status).toBe('complete');
    expect(step(home.body, 'team').status).toBe('pending');
    expect(
      (await f.mutate(0, f.path('onboarding/team'), {}, 'put')).status,
    ).toBe(200);
    const skipped = await agent.get(`/api/v1/${f.path('home')}`).expect(200);
    expect(step(skipped.body, 'team').status).toBe('skipped');
    const other = await (
      await f.agent(1)
    )
      .get(`/api/v1/${f.path('home')}`)
      .expect(200);
    expect(step(other.body, 'team').status).toBe('pending');
    expect(
      (await f.mutate(0, f.path('onboarding/team'), {}, 'delete')).status,
    ).toBe(200);
    expect(
      step((await agent.get(`/api/v1/${f.path('home')}`)).body, 'team').status,
    ).toBe('pending');
    await f.mutate(0, 'settings/preferences', {
      locale: 'en',
      timeZone: 'UTC',
      teamNotifications: true,
      revision: 0,
    });
    expect(
      step((await agent.get(`/api/v1/${f.path('home')}`)).body, 'preferences')
        .status,
    ).toBe('complete');
  });
  it('derives team and General review completion from real rows and rejects fake required-step completion', async () => {
    const team = await f.mutate(
      0,
      f.path('teams'),
      { name: 'Home team' },
      'post',
    );
    const settings = (
      await (await f.agent()).get(`/api/v1/${f.path('settings')}`)
    ).body;
    const { id: _id, reviewedAt: _reviewed, ...input } = settings;
    void _id;
    void _reviewed;
    expect((await f.mutate(0, f.path('settings'), input)).status).toBe(200);
    const home = (await (await f.agent()).get(`/api/v1/${f.path('home')}`))
      .body;
    expect(home.teamCount).toBe(1);
    for (const key of ['team', 'workspace-settings'])
      expect(
        home.checklist.find((row: { key: string }) => row.key === key).status,
      ).toBe('complete');
    expect(
      (await f.mutate(0, f.path('onboarding/verified'), {}, 'put')).status,
    ).toBe(400);
    expect(
      (
        await f.mutate(
          0,
          f.path('onboarding/team'),
          { membershipId: f.memberships[1] },
          'put',
        )
      ).status,
    ).toBe(400);
    await f.mutate(0, f.path(`teams/${team.body.team.id}`), {}, 'delete');
    expect(
      (await (await f.agent()).get(`/api/v1/${f.path('home')}`)).body.teamCount,
    ).toBe(0);
  });
  it('scopes home and dismissal records, enforces current grants and bounds the people summary', async () => {
    await (
      await f.agent()
    )
      .get(`/api/v1/${f.path('home', f.organizations[1])}`)
      .expect(404);
    await expect(
      f.db.onboardingDismissal.create({
        data: {
          organizationId: f.organizations[1]!,
          membershipId: f.memberships[0]!,
          step: 'team',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
    for (let index = 0; index < 6; index++) {
      const user = await f.db.user.create({
        data: {
          email: `home-${f.organizations[0]}-${index}@example.test`,
          name: `Home colleague ${index}`,
          passwordHash: f.hash,
          emailVerifiedAt: new Date(),
        },
      });
      f.users.push(user.id);
      await f.db.organizationMembership.create({
        data: {
          organizationId: f.organizations[0]!,
          userId: user.id,
          roleId: f.roles.get('MEMBER')!,
        },
      });
    }
    const home = await (
      await f.agent()
    )
      .get(`/api/v1/${f.path('home')}`)
      .expect(200);
    expect(home.body.memberCount).toBe(8);
    expect(home.body.people).toHaveLength(5);
    const grant = await f.db.rolePermission.findFirstOrThrow({
      where: {
        roleId: f.roles.get('MEMBER')!,
        permission: { key: 'members.read' },
      },
    });
    await f.db.rolePermission.delete({
      where: { organizationId_roleId_permissionId: grant },
    });
    const limited = await (
      await f.agent(1)
    )
      .get(`/api/v1/${f.path('home')}`)
      .expect(200);
    expect(limited.body.memberCount).toBeNull();
    expect(limited.body.people).toEqual([]);
    expect(
      limited.body.checklist.find((row: { key: string }) => row.key === 'team')
        .action,
    ).toBeNull();
    await f.db.organizationMembership.delete({
      where: { id: f.memberships[1]! },
    });
    await expect(
      f.app
        .get(HomeService)
        .read({
          organizationId: f.organizations[0]!,
          membershipId: f.memberships[1]!,
          userId: f.users[1]!,
        }),
    ).rejects.toMatchObject({ status: 404 });
  });
});
