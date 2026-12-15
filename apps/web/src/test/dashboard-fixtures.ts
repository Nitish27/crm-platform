import type {
  DashboardAttention,
  DashboardForecast,
  DashboardOptions,
  DashboardPipeline,
  DashboardPreference,
  DashboardRecords,
  DashboardSummary,
  DealView,
} from '@crm/contracts';

const DAY = 24 * 60 * 60 * 1000;
const daysFrom = (first: string, count: number) =>
  Array.from({ length: count }, (_, index) =>
    new Date(Date.parse(first) + index * DAY).toISOString().slice(0, 10),
  );

export function dashboardFixtures(deal: DealView) {
  const options: DashboardOptions = {
    today: '2026-12-14',
    timeZone: 'UTC',
    currency: 'USD',
    currencies: [
      { code: 'USD', deals: 3 },
      { code: 'EUR', deals: 1 },
    ],
    pipelines: [deal.pipeline],
    teams: [],
    owners: [],
    hasDeals: true,
    hasLeads: null,
  };
  const preferences: DashboardPreference = { settings: null, revision: null };
  const summary: DashboardSummary = {
    period: { from: '2026-11-15', to: '2026-12-14' },
    comparison: { from: '2026-10-16', to: '2026-11-14' },
    currency: 'USD',
    deals: {
      current: {
        wonAmount: '900.00',
        wonCount: 1,
        lostCount: 1,
        wonUnpriced: 0,
        winRate: 50,
        averageAmount: '900.00',
        cycleDays: 12,
      },
      previous: {
        wonAmount: '600.00',
        wonCount: 1,
        lostCount: 0,
        wonUnpriced: 0,
        winRate: 100,
        averageAmount: '600.00',
        cycleDays: 10,
      },
      open: { count: 2, amount: '5000.00', weighted: '1500.00', unpriced: 1 },
      target: { status: 'missing' },
      days: daysFrom('2026-11-15', 30).map((date) => ({
        date,
        amount: date === '2026-12-01' ? '900.00' : '0.00',
        count: date === '2026-12-01' ? 1 : 0,
        lost: 0,
        target: null,
      })),
      previousDays: daysFrom('2026-10-16', 30).map((date) => ({
        date,
        amount: date === '2026-11-02' ? '600.00' : '0.00',
        count: date === '2026-11-02' ? 1 : 0,
      })),
    },
    leads: null,
    tasks: { completed: 4, previousCompleted: 2, overdue: 0 },
  };
  const pipeline: DashboardPipeline = {
    currency: 'USD',
    count: 2,
    amount: '5000.00',
    weighted: '1500.00',
    unpriced: 1,
    averageAgeDays: 20,
    stages: [
      {
        id: deal.stage.id,
        name: deal.stage.name,
        pipeline: deal.pipeline,
        probability: 30,
        count: 2,
        amount: '5000.00',
        weighted: '1500.00',
        averageAgeDays: 20,
      },
    ],
  };
  const forecast: DashboardForecast = {
    horizon: 'month',
    period: { from: '2026-12-01', to: '2026-12-31' },
    today: '2026-12-14',
    currency: 'USD',
    target: { status: 'set', amount: '3000.00' },
    won: { count: 1, amount: '900.00' },
    open: { count: 1, amount: '4000.00', weighted: '1200.00', unpriced: 0 },
    late: { count: 0, amount: '0.00' },
    undated: 1,
    coverage: 1.9,
  };
  const attention: DashboardAttention = {
    total: 1,
    counts: {
      OVERDUE_TASK: 0,
      PAST_CLOSE_DATE: 0,
      MISSING_CLOSE_DATE: 0,
      MISSING_AMOUNT: 1,
      UNASSIGNED: 0,
      STALE: 0,
    },
    nextOffset: null,
    items: [{ deal, signals: ['MISSING_AMOUNT'] }],
  };
  const records: DashboardRecords = {
    kind: 'deals',
    total: 1,
    nextOffset: null,
    deals: [{ ...deal, name: 'Signed contract', amount: '900.00' }],
  };
  return {
    options,
    preferences,
    summary,
    pipeline,
    forecast,
    attention,
    records,
  };
}
