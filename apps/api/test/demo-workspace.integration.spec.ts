import {
  activityListSchema,
  companyListSchema,
  contactListSchema,
  dealListSchema,
  directoryViewsSchema,
  integrationsOverviewSchema,
  leadListSchema,
  salesReportSchema,
  savedReportListSchema,
  todaySchema,
  workflowListSchema,
} from '@crm/contracts';
import {
  removeDemoWorkspace,
  seedDemoWorkspace,
} from '../demo/demo-workspace.js';
import { SettingsFixture } from './settings-fixture.js';

describe('demo workspace seed', () => {
  const f = new SettingsFixture();
  const seed = (reset = false) =>
    seedDemoWorkspace(f.db, {
      ownerEmail: f.emails[0]!,
      timeZone: 'Asia/Kolkata',
      reset,
    });
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(async () => {
    await f.db.$transaction((tx) => removeDemoWorkspace(tx));
    await f.cleanup();
  });
  afterAll(() => f.close());

  it('fills every main screen with data the API accepts', async () => {
    const { organizationId, counts } = await seed();
    const agent = await f.agent();
    const read = async (tail: string) =>
      (await agent.get('/api/v1/' + f.path(tail, organizationId)).expect(200))
        .body;

    expect(companyListSchema.parse(await read('companies')).total).toBe(
      counts.companies,
    );
    expect(contactListSchema.parse(await read('contacts')).total).toBe(
      counts.contacts,
    );
    expect(leadListSchema.parse(await read('leads')).total).toBe(counts.leads);
    expect(dealListSchema.parse(await read('deals')).total).toBe(counts.deals);
    expect(activityListSchema.parse(await read('activities')).total).toBe(
      counts.activities,
    );

    const today = todaySchema.parse(await read('today'));
    expect(today.tasks?.todayCount).toBeGreaterThan(0);
    expect(today.tasks?.overdueCount).toBeGreaterThan(0);
    expect(today.deals?.items.length).toBeGreaterThan(0);
    expect(today.meetings?.length).toBeGreaterThan(0);

    const month = new Date().toISOString().slice(0, 7);
    const sales = salesReportSchema.parse(
      await read(`sales/report?month=${month}&currency=USD`),
    );
    expect(sales.wonCount).toBeGreaterThan(0);
    expect(sales.target).not.toBeNull();

    const integrations = integrationsOverviewSchema.parse(
      await read('integrations'),
    );
    expect(integrations.meetings.some(({ hasRecap }) => hasRecap)).toBe(true);
    expect(integrations.messages.length).toBeGreaterThan(0);
    expect(
      await f.db.auditLog.count({
        where: { organizationId, action: 'integration.email_queued' },
      }),
    ).toBe(integrations.messages.length);
    expect(
      workflowListSchema.parse(await read('workflows')).workflows,
    ).toHaveLength(counts.workflows);
    expect(
      savedReportListSchema.parse(await read('reports')).reports,
    ).toHaveLength(counts.reports);
    expect(
      directoryViewsSchema.parse(await read('directory/views?kind=deal')).views,
    ).toHaveLength(1);
  });

  it('logs calls and meetings by named teammates over the last two weeks', async () => {
    const { organizationId } = await seed();
    const now = Date.now();
    const logged = await f.db.recordActivity.findMany({
      where: { organizationId, kind: { in: ['CALL', 'MEETING'] } },
    });
    expect(logged.length).toBeGreaterThanOrEqual(24);
    expect(new Set(logged.map(({ kind }) => kind))).toEqual(
      new Set(['CALL', 'MEETING']),
    );
    for (const row of logged) {
      expect(row.occurredAt.getTime()).toBeGreaterThan(now - 15 * 86_400_000);
      expect(row.occurredAt.getTime()).toBeLessThanOrEqual(now);
      expect(row.outcome).not.toBeNull();
      expect(row.authorMembershipId).not.toBeNull();
      expect(row.direction === null).toBe(row.kind === 'MEETING');
    }
    expect(logged.some((row) => row.createdAt > row.occurredAt)).toBe(true);

    const everything = await f.db.recordActivity.findMany({
      where: { organizationId },
      select: {
        kind: true,
        authorName: true,
        occurredAt: true,
        createdAt: true,
      },
    });
    expect(everything.every(({ authorName }) => authorName)).toBe(true);
    expect(
      everything
        .filter(({ kind }) => kind !== 'CALL' && kind !== 'MEETING')
        .every((row) => row.occurredAt.getTime() === row.createdAt.getTime()),
    ).toBe(true);

    const agent = await f.agent();
    const counts = await agent
      .get('/api/v1/' + f.path('activities/counts', organizationId))
      .expect(200);
    expect(counts.body.counts.CALL).toBeGreaterThan(0);
    expect(counts.body.counts.MEETING).toBeGreaterThan(0);
  });

  it('leaves nothing for the background workers to send or run', async () => {
    const { organizationId } = await seed();
    expect(
      await f.db.mailDelivery.count({
        where: { organizationId, payload: { not: null } },
      }),
    ).toBe(0);
    expect(
      await f.db.workflowRun.count({
        where: { organizationId, status: 'QUEUED' },
      }),
    ).toBe(0);
  });

  it('rebuilds only the demo workspace, and only when asked', async () => {
    const other = f.organizations[0]!;
    const { organizationId } = await seed();
    await expect(seed()).rejects.toThrow('--reset');
    expect(
      await f.db.organization.count({ where: { id: organizationId } }),
    ).toBe(1);

    const rebuilt = await seed(true);
    expect(rebuilt.organizationId).not.toBe(organizationId);
    expect(
      await f.db.organization.count({
        where: { id: { in: [organizationId, other] } },
      }),
    ).toBe(1);
    expect(await f.db.organization.count({ where: { id: other } })).toBe(1);
  });

  it('never replaces a real workspace that uses the same address', async () => {
    await f.db.organization.update({
      where: { id: f.organizations[0]! },
      data: { slug: 'brightwave-demo' },
    });
    await expect(seed(true)).rejects.toThrow('already exists');
    expect(
      await f.db.organization.count({ where: { id: f.organizations[0]! } }),
    ).toBe(1);
  });
});
