import { todaySchema } from '@crm/contracts';
import { SettingsFixture } from './settings-fixture.js';

type ActivityList = { activities: { id: string }[]; nextCursor: string | null };
const DAY = 24 * 60 * 60 * 1000;
const day = (offset: number) =>
  new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);

describe('what one member should look at today', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(async () => {
    await f.seed();
    await f.db.organizationSetting.updateMany({
      where: { organizationId: { in: f.organizations } },
      data: { timeZone: 'UTC' },
    });
  });
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  async function post(actor: number, tail: string, body: object) {
    const organizationId = f.organizations[actor === 2 ? 1 : 0]!;
    const result = await f.mutate(
      actor,
      f.path(tail, organizationId),
      body,
      'post',
    );
    expect(result.status).toBe(201);
    return result.body;
  }
  async function contact(actor = 0) {
    const { contact } = await post(actor, 'contacts', { firstName: 'Morgan' });
    return { kind: 'contact' as const, id: contact.id as string };
  }
  async function deal(
    fields: object = {},
    kind: 'OPEN' | 'WON' = 'OPEN',
    actor = 0,
  ) {
    const stage = await f.db.salesStage.findFirstOrThrow({
      where: { organizationId: f.organizations[actor === 2 ? 1 : 0]!, kind },
    });
    const result = await post(actor, 'deals', {
      name: 'Renewal',
      pipelineId: stage.pipelineId,
      stageId: stage.id,
      amount: '100.00',
      expectedCloseDate: day(30),
      ...fields,
    });
    return result.deal.id as string;
  }
  const task = async (
    record: { kind: string; id: string },
    title: string,
    dueDate: string | null,
    actor = 0,
  ) =>
    (await post(actor, 'activities', { kind: 'TASK', record, title, dueDate }))
      .activity.id as string;
  async function today(actor = 0) {
    const organizationId = f.organizations[actor === 2 ? 1 : 0]!;
    const { body } = await (
      await f.agent(actor)
    )
      .get('/api/v1/' + f.path('today', organizationId))
      .expect(200);
    return todaySchema.parse(body);
  }

  it('lists only open due tasks assigned to the member, oldest first', async () => {
    const record = await contact();
    const due = await task(record, 'Due today', day(0));
    const late = await task(record, 'Overdue', day(-3));
    await task(record, 'Later', day(5));
    await task(record, 'Someday', null);
    await task(record, 'For a colleague', day(-1), 1);
    const done = await task(record, 'Finished', day(-2));
    await f.mutate(0, f.path('activities/' + done), {
      kind: 'TASK',
      revision: 0,
      completed: true,
    });
    const { date, tasks } = await today();
    expect(date).toBe(day(0));
    expect(tasks).toMatchObject({ overdueCount: 1, todayCount: 1 });
    expect(tasks!.items.map(({ id }) => id)).toEqual([late, due]);
  });

  it('shows owned and unassigned open deals with their strongest signal', async () => {
    const past = await deal({ expectedCloseDate: day(-10), amount: null });
    const unpriced = await deal({ amount: null });
    await deal();
    await deal({ expectedCloseDate: day(-10) }, 'WON');
    const colleague = await deal({ expectedCloseDate: day(-10) });
    await f.db.deal.updateMany({
      where: { id: { in: [past, unpriced] } },
      data: { ownerMembershipId: f.memberships[0]! },
    });
    await f.db.deal.update({
      where: { id: colleague },
      data: { ownerMembershipId: f.memberships[1]! },
    });
    await f.db.deal.updateMany({
      where: {
        organizationId: f.organizations[0]!,
        id: { notIn: [past, unpriced, colleague] },
      },
      data: { ownerMembershipId: f.memberships[0]! },
    });
    const { deals } = await today();
    expect(deals!.currency).toBe('USD');
    expect(deals!.total).toBe(2);
    expect(deals!.items.map((item) => [item.deal.id, item.signal])).toEqual([
      [past, 'PAST_CLOSE_DATE'],
      [unpriced, 'MISSING_AMOUNT'],
    ]);
  });

  it('lists meetings on the workspace day and leaves out cancelled ones', async () => {
    const at = (offset: number) => new Date(`${day(offset)}T12:00:00.000Z`);
    const meeting = (title: string, startsAt: Date, cancelledAt?: Date) =>
      f.db.calendarMeeting.create({
        data: {
          organizationId: f.organizations[0]!,
          title,
          description: '',
          startsAt,
          endsAt: new Date(startsAt.getTime() + 30 * 60 * 1000),
          cancelledAt: cancelledAt ?? null,
        },
      });
    await meeting('Kickoff', at(0));
    await meeting('Tomorrow', at(1));
    await meeting('Yesterday', at(-1));
    await meeting('Called off', at(0), new Date());
    expect((await today()).meetings!.map(({ title }) => title)).toEqual([
      'Kickoff',
    ]);
  });

  it('keeps tenants apart and drops sections when a grant is removed', async () => {
    await task(await contact(2), 'Foreign task', day(-1), 2);
    await deal({ expectedCloseDate: day(-10) }, 'OPEN', 2);
    expect(await today()).toMatchObject({
      tasks: { overdueCount: 0, items: [] },
      deals: { total: 0, items: [], currency: null },
      meetings: [],
    });
    await (
      await f.agent()
    )
      .get('/api/v1/' + f.path('today', f.organizations[1]))
      .expect(404);
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        roleId: f.roles.get('MEMBER')!,
        permission: {
          key: {
            in: ['activities.read', 'pipelines.read', 'integrations.read'],
          },
        },
      },
    });
    expect(await today(1)).toMatchObject({
      tasks: null,
      deals: null,
      meetings: null,
    });
  });

  it('pages tasks by due date with undated tasks last', async () => {
    const record = await contact();
    const expected = [
      await task(record, 'First', day(-2)),
      await task(record, 'Second', day(1)),
      ...[
        await task(record, 'Undated one', null),
        await task(record, 'Undated two', null),
      ].sort(),
    ];
    const agent = await f.agent();
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const { body }: { body: ActivityList } = await agent
        .get('/api/v1/' + f.path('activities'))
        .query({
          kind: 'TASK',
          sort: 'due',
          limit: 1,
          ...(cursor ? { cursor } : {}),
        })
        .expect(200);
      seen.push(...body.activities.map(({ id }) => id));
      cursor = body.nextCursor;
    } while (cursor && seen.length < 10);
    expect(seen).toEqual(expected);
    await agent
      .get('/api/v1/' + f.path('activities'))
      .query({ sort: 'due' })
      .expect(400);
  });
});
