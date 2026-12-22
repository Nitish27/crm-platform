import {
  dashboardAttentionSchema,
  dashboardForecastSchema,
  dashboardLeadsSchema,
  dashboardOptionsSchema,
  dashboardPipelineSchema,
  dashboardPreferenceSchema,
  dashboardRecordsSchema,
  dashboardSummarySchema,
  dashboardTeamSchema,
  type DashboardSettings,
  type LeadStatus,
} from '@crm/contracts';
import type { z } from 'zod';
import type { Prisma } from '../src/generated/prisma/client.js';
import { SettingsFixture } from './settings-fixture.js';

const DAY = 24 * 60 * 60 * 1000;
const day = (offset: number) =>
  new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const date = (value: string) => new Date(`${value}T00:00:00.000Z`);
/** A closed month in the past, so the clock never changes a result. */
const MARCH = { range: 'custom', from: '2026-03-01', to: '2026-03-31' };
const schemas = {
  attention: dashboardAttentionSchema,
  forecast: dashboardForecastSchema,
  leads: dashboardLeadsSchema,
  options: dashboardOptionsSchema,
  pipeline: dashboardPipelineSchema,
  preferences: dashboardPreferenceSchema,
  records: dashboardRecordsSchema,
  summary: dashboardSummarySchema,
  team: dashboardTeamSchema,
};
type Endpoint = keyof typeof schemas;
type Result<Key extends Endpoint> = z.infer<(typeof schemas)[Key]>;

describe('dashboard analytics', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(async () => {
    await f.seed();
    await timeZone('UTC');
  });
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  const timeZone = (value: string) =>
    f.db.organizationSetting.updateMany({
      where: { organizationId: { in: f.organizations } },
      data: { timeZone: value },
    });
  const home = (actor: number) => f.organizations[actor === 2 ? 1 : 0]!;
  async function get(actor: number, endpoint: Endpoint, query: object = {}) {
    return (await f.agent(actor))
      .get('/api/v1/' + f.path('dashboard/' + endpoint, home(actor)))
      .query(query);
  }
  async function read<Key extends Endpoint>(
    endpoint: Key,
    query: object = {},
    actor = 0,
  ) {
    const { status, body } = await get(actor, endpoint, query);
    expect({ status, body }).toMatchObject({ status: 200 });
    return schemas[endpoint].parse(body) as Result<Key>;
  }

  async function deal(
    kind: 'OPEN' | 'WON' | 'LOST',
    fields: Partial<Prisma.DealUncheckedCreateInput> = {},
    actor = 0,
  ) {
    const organizationId = home(actor);
    const stage = await f.db.salesStage.findFirstOrThrow({
      where: {
        organizationId,
        kind,
        ...(fields.pipelineId ? { pipelineId: fields.pipelineId } : {}),
      },
      orderBy: { position: 'asc' },
    });
    const closed =
      kind === 'OPEN' ? {} : { closedAt: new Date('2026-03-10T12:00:00Z') };
    const row = await f.db.deal.create({
      data: {
        organizationId,
        pipelineId: stage.pipelineId,
        stageId: stage.id,
        name: 'Renewal',
        amount: '100.00',
        ownerMembershipId: f.memberships[actor]!,
        ...closed,
        ...fields,
      },
    });
    return row.id;
  }
  async function contact() {
    const row = await f.db.contact.create({
      data: { organizationId: f.organizations[0]!, firstName: 'Morgan' },
    });
    return row.id;
  }
  async function lead(
    status: LeadStatus,
    fields: Partial<Prisma.LeadUncheckedCreateInput> = {},
  ) {
    const row = await f.db.lead.create({
      data: {
        organizationId: f.organizations[0]!,
        firstName: 'Alex',
        source: 'Website',
        status,
        createdAt: new Date('2026-03-05T12:00:00Z'),
        convertedAt:
          status === 'CONVERTED' ? new Date('2026-03-08T12:00:00Z') : null,
        ...fields,
      },
    });
    return row.id;
  }
  const target = (month: string, amount: string, currency = 'USD') =>
    f.db.salesTarget.create({
      data: {
        organizationId: f.organizations[0]!,
        month: date(month),
        currency,
        amount,
      },
    });
  async function revoke(...keys: string[]) {
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        roleId: f.roles.get('MEMBER')!,
        permission: { key: { in: keys } },
      },
    });
  }
  async function team(...members: number[]) {
    const row = await f.db.team.create({
      data: { organizationId: f.organizations[0]!, name: 'North' },
    });
    await f.db.teamMembership.createMany({
      data: members.map((index) => ({
        organizationId: f.organizations[0]!,
        teamId: row.id,
        organizationMembershipId: f.memberships[index]!,
      })),
    });
    return row.id;
  }

  it('totals closed deals for a period and the period before it', async () => {
    const created = new Date('2026-02-28T12:00:00Z');
    await deal('WON', { amount: '1000.00', createdAt: created });
    await deal('WON', {
      amount: '500.50',
      createdAt: created,
      closedAt: new Date('2026-03-30T12:00:00Z'),
    });
    await deal('WON', { amount: null });
    await deal('LOST', { amount: '900.00' });
    await deal('WON', {
      amount: '200.00',
      closedAt: new Date('2026-02-20T12:00:00Z'),
    });
    await deal('WON', {
      amount: '7000.00',
      closedAt: new Date('2026-04-01T00:00:00Z'),
    });
    const { period, comparison, deals } = await read('summary', MARCH);
    expect(period).toEqual({ from: '2026-03-01', to: '2026-03-31' });
    expect(comparison).toEqual({ from: '2026-01-29', to: '2026-02-28' });
    expect(deals!.current).toEqual({
      wonAmount: '1500.50',
      wonCount: 3,
      lostCount: 1,
      wonUnpriced: 1,
      winRate: 75,
      averageAmount: '750.25',
      // Ten and thirty days. The third deal has no time in the pipeline.
      cycleDays: 20,
    });
    expect(deals!.previous).toMatchObject({
      wonAmount: '200.00',
      winRate: 100,
    });
    expect(deals!.days).toHaveLength(31);
    expect(deals!.previousDays).toHaveLength(31);
    expect(deals!.days[9]).toEqual({
      date: '2026-03-10',
      amount: '1000.00',
      count: 2,
      lost: 1,
      target: null,
    });
    const none = await read('summary', { ...MARCH, compare: 'none' });
    expect(none).toMatchObject({
      comparison: null,
      deals: { previous: null, previousDays: [] },
      leads: { previous: null },
      tasks: { previousCompleted: null },
    });
  });

  it('puts a closing time on the workspace day, not the UTC day', async () => {
    await deal('WON', { closedAt: new Date('2026-03-31T20:00:00Z') });
    const won = async () =>
      (await read('summary', MARCH)).deals!.current.wonCount;
    expect(await won()).toBe(1);
    await timeZone('Asia/Kolkata');
    expect(await won()).toBe(0);
    const april = await read('summary', {
      range: 'custom',
      from: '2026-04-01',
      to: '2026-04-01',
    });
    expect(april.deals!.days).toMatchObject([{ date: '2026-04-01', count: 1 }]);
  });

  it('never adds up different currencies', async () => {
    await deal('WON', { amount: '100.00' });
    await deal('OPEN', { amount: '100.00' });
    await deal('WON', { amount: '9000.00', currency: 'INR' });
    const { currency, currencies } = await read('options');
    expect(currency).toBe('USD');
    expect(currencies).toEqual([
      { code: 'USD', deals: 2 },
      { code: 'INR', deals: 1 },
    ]);
    expect(await read('summary', MARCH)).toMatchObject({
      currency: 'USD',
      deals: { current: { wonAmount: '100.00', wonCount: 1 } },
    });
    expect(await read('summary', { ...MARCH, currency: 'INR' })).toMatchObject({
      currency: 'INR',
      deals: {
        current: { wonAmount: '9000.00', wonCount: 1 },
        open: { count: 0, amount: '0.00' },
      },
    });
  });

  it('spreads monthly targets over days and says when one is missing', async () => {
    await deal('WON');
    await target('2026-03-01', '3100.00');
    const result = async (query: object) =>
      (await read('summary', { ...MARCH, ...query })).deals!.target;
    expect(await result({})).toEqual({ status: 'set', amount: '3100.00' });
    expect(await result({ to: '2026-03-10' })).toEqual({
      status: 'set',
      amount: '1000.00',
    });
    expect(await result({ to: '2026-04-02' })).toEqual({ status: 'missing' });
    expect(await result({ currency: 'EUR' })).toEqual({ status: 'missing' });
    expect(await result({ owner: 'mine' })).toEqual({ status: 'filtered' });
    const { deals } = await read('summary', MARCH);
    expect(deals!.days[0]!.target).toBe('100.00');
  });

  it('filters by owner, team and pipeline', async () => {
    await deal('WON', { amount: '10.00' });
    await deal('WON', {
      amount: '20.00',
      ownerMembershipId: f.memberships[1]!,
    });
    await deal('WON', { amount: '40.00', ownerMembershipId: null });
    const pipeline = await f.db.salesPipeline.create({
      data: {
        organizationId: f.organizations[0]!,
        name: 'Partners',
        stages: {
          create: { name: 'Won', kind: 'WON', probability: 100, position: 0 },
        },
      },
    });
    await deal('WON', { amount: '80.00', pipelineId: pipeline.id });
    const teamId = await team(1);
    const won = async (query: object) =>
      (await read('summary', { ...MARCH, ...query })).deals!.current.wonAmount;
    expect(await won({})).toBe('150.00');
    expect(await won({ owner: 'mine' })).toBe('90.00');
    expect(await won({ owner: 'unassigned' })).toBe('40.00');
    expect(await won({ owner: f.memberships[1]! })).toBe('20.00');
    expect(await won({ teamId })).toBe('20.00');
    expect(await won({ teamId, owner: 'mine' })).toBe('0.00');
    expect(await won({ pipelineId: pipeline.id })).toBe('80.00');
    const members = async (query: object) =>
      (await read('team', { ...MARCH, ...query })).members.map(
        ({ id, wonAmount }) => [id, wonAmount],
      );
    expect(await members({ teamId })).toEqual([[f.memberships[1], '20.00']]);
    expect(await members({ owner: 'unassigned' })).toEqual([]);
  });

  it('reports open value, weighted value and age for every stage', async () => {
    await deal('OPEN', {
      amount: '1000.00',
      createdAt: new Date(Date.now() - 10 * DAY),
    });
    await deal('OPEN', {
      amount: null,
      createdAt: new Date(Date.now() - 20 * DAY),
    });
    await deal('WON');
    const pipeline = await read('pipeline');
    const [first, ...rest] = pipeline.stages;
    expect(pipeline).toMatchObject({
      count: 2,
      amount: '1000.00',
      weighted: (first!.probability * 10).toFixed(2),
      unpriced: 1,
      averageAgeDays: 15,
    });
    expect(first).toMatchObject({ count: 2, averageAgeDays: 15 });
    expect(rest.length).toBeGreaterThan(0);
    expect(
      rest.every(
        ({ count, averageAgeDays }) => !count && averageAgeDays === null,
      ),
    ).toBe(true);
  });

  it('forecasts from won and dated open deals only', async () => {
    const today = day(0);
    const month = today.slice(0, 7) + '-01';
    const next = new Date(date(month));
    next.setUTCMonth(next.getUTCMonth() + 1);
    const before = new Date(date(month).getTime() - DAY);
    const last = new Date(next.getTime() - DAY);
    await target(month, '1000.00');
    await deal('WON', { amount: '200.00', closedAt: new Date() });
    await deal('OPEN', { amount: '1600.00', expectedCloseDate: last });
    await deal('OPEN', { amount: '50.00', expectedCloseDate: before });
    await deal('OPEN', { amount: '60.00', expectedCloseDate: next });
    await deal('OPEN', { amount: '70.00', expectedCloseDate: null });
    const { probability } = (await read('pipeline')).stages[0]!;
    expect(await read('forecast')).toEqual({
      horizon: 'month',
      period: { from: month, to: last.toISOString().slice(0, 10) },
      today,
      currency: 'USD',
      target: { status: 'set', amount: '1000.00' },
      won: { count: 1, amount: '200.00' },
      open: {
        count: 1,
        amount: '1600.00',
        weighted: (probability * 16).toFixed(2),
        unpriced: 0,
      },
      late: { count: 1, amount: '50.00' },
      undated: 1,
      coverage: 2,
    });
  });

  it('follows one group of leads from creation to a won deal', async () => {
    const won = await contact();
    const open = await contact();
    const none = await contact();
    await lead('NEW');
    await lead('ATTEMPTING', { source: ' website ' });
    await lead('DISQUALIFIED', { source: '' });
    await lead('QUALIFIED');
    await lead('CONVERTED', { convertedContactId: won });
    await lead('CONVERTED', { convertedContactId: open, source: 'Referral' });
    await lead('CONVERTED', { convertedContactId: none, source: 'Referral' });
    await lead('NEW', { createdAt: new Date('2026-04-02T12:00:00Z') });
    await deal('WON', { contactId: won, amount: '300.00' });
    await deal('WON', { contactId: won, amount: '900.00', currency: 'EUR' });
    await deal('OPEN', { contactId: open });
    await deal('OPEN');
    // A deal that no lead led to must not enter the funnel.
    await deal('WON', { amount: '5000.00' });
    const result = await read('leads', MARCH);
    expect(result.funnel.map(({ step, count }) => [step, count])).toEqual([
      ['created', 7],
      ['worked', 6],
      ['qualified', 4],
      ['converted', 3],
      ['with_deal', 2],
      ['won_lead', 1],
    ]);
    expect(result.disqualified).toBe(1);
    expect(result.sources).toHaveLength(3);
    expect(result.sources[0]).toMatchObject({
      leads: 4,
      qualified: 2,
      converted: 1,
      won: 1,
      wonAmount: '300.00',
    });
    expect(result.sources[0]!.source.toLowerCase()).toBe('website');
    expect(result.sources[1]).toEqual({
      source: 'Referral',
      leads: 2,
      qualified: 2,
      converted: 2,
      won: 0,
      wonAmount: '0.00',
    });
    const { leads } = await read('summary', MARCH);
    expect(leads!.current).toEqual({
      created: 7,
      converted: 3,
      conversionRate: 42.9,
    });
    expect(leads!.days.reduce((sum, { count }) => sum + count, 0)).toBe(7);
  });

  it('opens exactly the records each number counts', async () => {
    const won = await contact();
    await deal('WON', { amount: '300.00', contactId: won });
    await deal('LOST');
    const large = await deal('OPEN', { amount: '900.00' });
    const small = await deal('OPEN', { amount: '10.00' });
    await lead('NEW');
    await lead('QUALIFIED', { source: 'WEBSITE ' });
    const converted = await lead('CONVERTED', {
      convertedContactId: won,
      source: 'Referral',
    });
    const { deals } = await read('summary', MARCH);
    const { funnel, sources } = await read('leads', MARCH);
    const { stages } = await read('pipeline');
    const records = (query: object) => read('records', { ...MARCH, ...query });
    expect((await records({ set: 'won' })).total).toBe(deals!.current.wonCount);
    expect((await records({ set: 'lost' })).total).toBe(
      deals!.current.lostCount,
    );
    const open = await records({ set: 'open', stageId: stages[0]!.id });
    expect(open.total).toBe(stages[0]!.count);
    expect(open.kind === 'deals' && open.deals.map(({ id }) => id)).toEqual([
      large,
      small,
    ]);
    for (const { step, count } of funnel)
      expect((await records({ set: step })).total).toBe(count);
    for (const { source, leads } of sources)
      expect((await records({ set: 'created', source })).total).toBe(leads);
    const step = await records({ set: 'won_lead' });
    expect(step.kind === 'leads' && step.leads.map(({ id }) => id)).toEqual([
      converted,
    ]);
  });

  it('pages through the records behind a number', async () => {
    const stage = await f.db.salesStage.findFirstOrThrow({
      where: { organizationId: f.organizations[0]!, kind: 'WON' },
    });
    await f.db.deal.createMany({
      data: Array.from({ length: 27 }, (_, index) => ({
        organizationId: f.organizations[0]!,
        pipelineId: stage.pipelineId,
        stageId: stage.id,
        name: `Deal ${index}`,
        closedAt: new Date('2026-03-10T12:00:00Z'),
      })),
    });
    const first = await read('records', { ...MARCH, set: 'won' });
    const second = await read('records', { ...MARCH, set: 'won', offset: 25 });
    expect(first).toMatchObject({ total: 27, nextOffset: 25 });
    expect(second).toMatchObject({ total: 27, nextOffset: null });
    const ids = [first, second].flatMap((page) =>
      page.kind === 'deals' ? page.deals.map(({ id }) => id) : [],
    );
    expect(new Set(ids).size).toBe(27);
  });

  it('credits each member for their own records and tasks', async () => {
    await deal('WON', { amount: '70.00' });
    await deal('LOST');
    await deal('OPEN', { amount: '5.00' });
    await lead('QUALIFIED', { ownerMembershipId: f.memberships[0]! });
    const contactId = await contact();
    const task = (fields: object) =>
      f.db.recordActivity.create({
        data: {
          organizationId: f.organizations[0]!,
          contactId,
          kind: 'TASK',
          title: 'Call',
          assigneeMembershipId: f.memberships[0]!,
          ...fields,
        },
      });
    await task({ completedAt: new Date('2026-03-12T12:00:00Z') });
    await task({ dueDate: date(day(-1)) });
    await task({ dueDate: date(day(0)) });
    await task({ kind: 'NOTE', assigneeMembershipId: null });
    const { members } = await read('team', MARCH);
    const byId = new Map(members.map((member) => [member.id, member]));
    expect(byId.get(f.memberships[0]!)).toMatchObject({
      openCount: 1,
      openAmount: '5.00',
      wonCount: 1,
      wonAmount: '70.00',
      lostCount: 1,
      winRate: 50,
      leads: 1,
      qualifiedLeads: 1,
      tasksCompleted: 1,
      overdueTasks: 1,
    });
    expect(byId.get(f.memberships[1]!)).toMatchObject({
      wonCount: 0,
      wonAmount: '0.00',
      winRate: null,
      overdueTasks: 0,
    });
    expect((await read('summary', MARCH)).tasks).toEqual({
      completed: 1,
      previousCompleted: 0,
      overdue: 1,
    });
  });

  it('gives every reason a deal needs attention and filters by one', async () => {
    const late = await deal('OPEN', {
      amount: null,
      expectedCloseDate: date(day(-4)),
    });
    const loose = await deal('OPEN', {
      expectedCloseDate: date(day(9)),
      ownerMembershipId: null,
    });
    await deal('OPEN', { expectedCloseDate: date(day(9)) });
    await deal('WON', { expectedCloseDate: date(day(-4)) });
    const all = await read('attention');
    expect(all).toMatchObject({
      total: 2,
      nextOffset: null,
      counts: {
        PAST_CLOSE_DATE: 1,
        MISSING_AMOUNT: 1,
        UNASSIGNED: 1,
        STALE: 0,
      },
    });
    expect(all.items.map(({ deal, signals }) => [deal.id, signals])).toEqual([
      [late, ['PAST_CLOSE_DATE', 'MISSING_AMOUNT']],
      [loose, ['UNASSIGNED']],
    ]);
    const one = await read('attention', { signal: 'UNASSIGNED' });
    expect(one.items.map(({ deal }) => deal.id)).toEqual([loose]);
    expect(await read('attention', { limit: 1 })).toMatchObject({
      total: 2,
      nextOffset: 1,
    });
    // An owner choice must also hold for the deals nobody owns.
    expect(
      await read('attention', { owner: 'mine', signal: 'UNASSIGNED' }),
    ).toMatchObject({ total: 0, counts: { UNASSIGNED: 0 } });
  });

  it('keeps tenants apart', async () => {
    await deal('WON', {}, 2);
    await deal('OPEN', { amount: null }, 2);
    expect(await read('options')).toMatchObject({
      currency: null,
      currencies: [],
      hasDeals: false,
      hasLeads: false,
    });
    expect(await read('summary', MARCH)).toMatchObject({
      currency: null,
      deals: { current: { wonCount: 0, winRate: null }, open: { count: 0 } },
    });
    expect(await read('attention')).toMatchObject({ total: 0, items: [] });
    expect((await read('team', MARCH)).members).toHaveLength(2);
    const foreign = { owner: f.memberships[2]! };
    expect(await read('records', { ...MARCH, set: 'won', ...foreign })).toEqual(
      { kind: 'deals', total: 0, nextOffset: null, deals: [] },
    );
    const agent = await f.agent();
    for (const endpoint of Object.keys(schemas))
      await agent
        .get('/api/v1/' + f.path('dashboard/' + endpoint, f.organizations[1]))
        .expect(404);
    const foreignSave = await f.mutate(
      0,
      f.path('dashboard/preferences', f.organizations[1]),
      { settings: settings(), revision: null },
      'put',
    );
    expect(foreignSave.status).toBe(404);
    expect(
      await f.db.dashboardPreference.count({
        where: { organizationId: f.organizations[1]! },
      }),
    ).toBe(0);
  });

  it('closes each endpoint and section without its grant', async () => {
    await deal('WON');
    await lead('NEW');
    const status = async (endpoint: Endpoint, query: object = {}) =>
      (await get(1, endpoint, query)).status;
    expect(await status('pipeline')).toBe(200);
    await revoke('deals.read', 'activities.read', 'members.read');
    expect(await read('summary', MARCH, 1)).toMatchObject({
      currency: null,
      deals: null,
      leads: { current: { created: 1 } },
      tasks: null,
    });
    expect(await read('options', {}, 1)).toMatchObject({
      currencies: [],
      owners: [],
      hasDeals: null,
      hasLeads: true,
    });
    const { funnel, sources } = await read('leads', MARCH, 1);
    expect(funnel.map(({ step }) => step)).toEqual([
      'created',
      'worked',
      'qualified',
      'converted',
    ]);
    expect(sources[0]).toMatchObject({ won: null, wonAmount: null });
    for (const endpoint of [
      'pipeline',
      'forecast',
      'team',
      'attention',
    ] as const)
      expect(await status(endpoint)).toBe(403);
    expect(await status('records', { set: 'won' })).toBe(403);
    expect(await status('records', { set: 'won_lead' })).toBe(403);
    expect(await status('records', { set: 'created' })).toBe(200);
    await revoke('leads.read');
    expect(await status('leads')).toBe(403);
    expect(await status('records', { set: 'created' })).toBe(403);
    expect((await read('summary', MARCH, 1)).leads).toBeNull();
  });

  it('rejects dates and filters it cannot use', async () => {
    for (const query of [
      { range: 'custom' },
      { range: 'custom', from: '2026-03-02', to: '2026-03-01' },
      { range: 'custom', from: '2024-01-01', to: '2026-03-01' },
      { range: 'last7', from: '2026-03-01' },
      { range: 'forever' },
      { owner: 'everyone' },
      { currency: 'BTC' },
    ])
      expect((await get(0, 'summary', query)).status).toBe(400);
    const { body } = await get(0, 'summary', { range: 'custom' });
    expect(body.fields).toEqual({ from: 'Choose a start date.' });
  });

  const settings = (
    fields: Partial<DashboardSettings> = {},
  ): DashboardSettings => ({
    view: 'team',
    range: 'this_month',
    compare: 'year',
    layouts: { team: [{ id: 'team', size: 12 }] },
    kpis: { team: ['won', 'winRate'] },
    ...fields,
  });
  const save = (actor: number, body: object) =>
    f.mutate(actor, f.path('dashboard/preferences'), body, 'put');

  it('keeps one private layout for each member', async () => {
    expect(await read('preferences')).toEqual({
      settings: null,
      revision: null,
    });
    const first = await save(0, { settings: settings(), revision: null });
    expect([first.status, first.body.revision]).toEqual([200, 0]);
    expect(await read('preferences')).toEqual({
      settings: settings(),
      revision: 0,
    });
    expect((await read('preferences', {}, 1)).settings).toBeNull();

    const next = settings({ view: 'mine' });
    expect((await save(0, { settings: next, revision: 0 })).status).toBe(200);
    const stale = await save(0, { settings: settings(), revision: 0 });
    expect([stale.status, stale.body.code]).toEqual([409, 'SETTINGS_CONFLICT']);
    expect(await read('preferences')).toEqual({ settings: next, revision: 1 });
  });

  it('refuses a layout it does not know and a request without proof', async () => {
    const twice = [
      { id: 'team', size: 12 },
      { id: 'team', size: 6 },
    ];
    for (const layouts of [
      { team: twice },
      { team: [{ id: 'weather', size: 12 }] },
      { team: [{ id: 'team', size: 5 }] },
    ])
      expect(
        (
          await save(0, {
            settings: { ...settings(), layouts },
            revision: null,
          })
        ).status,
      ).toBe(400);
    await (
      await f.agent()
    )
      .put('/api/v1/' + f.path('dashboard/preferences'))
      .set('Origin', f.config.WEB_ORIGIN)
      .send({ settings: settings(), revision: null })
      .expect(403);
    expect((await read('preferences')).settings).toBeNull();
  });
});
