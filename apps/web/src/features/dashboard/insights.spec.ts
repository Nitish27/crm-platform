import type { DashboardSummary } from '@crm/contracts';
import { describe, expect, it } from 'vitest';
import { amountFormat } from './dashboard-format';
import { kpis } from './dashboard-kpis';
import { findInsights, type InsightData } from './insights';

const locale = 'en-US';
const format = { amount: amountFormat(locale, 'USD'), locale };
const totals = {
  wonAmount: '1200.00',
  wonCount: 8,
  lostCount: 2,
  wonUnpriced: 0,
  winRate: 80,
  averageAmount: '150.00',
  cycleDays: 12,
};
type Deals = NonNullable<DashboardSummary['deals']>;
const summary = (deals: Partial<Deals> = {}): DashboardSummary => ({
  period: { from: '2026-03-01', to: '2026-03-31' },
  comparison: { from: '2026-01-29', to: '2026-02-28' },
  currency: 'USD',
  deals: {
    current: totals,
    previous: { ...totals, winRate: 50, wonCount: 5, lostCount: 5 },
    open: { count: 1, amount: '10.00', weighted: '5.00', unpriced: 0 },
    target: { status: 'set', amount: '1000.00' },
    days: [],
    previousDays: [],
    ...deals,
  },
  leads: null,
  tasks: null,
});
const find = (data: InsightData) => findInsights(data, format);

describe('rule-based findings', () => {
  it('compares won value with target and win rate with the period before', () => {
    expect(find({ summary: summary() }).map(({ text }) => text)).toEqual([
      'Won value is $200 above the target of $1,000 for this period.',
      'Win rate rose from 50% to 80%.',
    ]);
  });
  it('stays silent close to target, without one, and on small samples', () => {
    expect(
      find({
        summary: summary({
          target: { status: 'set', amount: '1180.00' },
          previous: { ...totals, winRate: 0, wonCount: 0, lostCount: 4 },
        }),
      }),
    ).toEqual([]);
    expect(
      find({
        summary: summary({ target: { status: 'missing' }, previous: null }),
      }),
    ).toEqual([]);
    expect(find({})).toEqual([]);
  });
  it('names the slow stage and the source that converts best', () => {
    const period = { from: '2026-03-01', to: '2026-03-31' };
    const stage = (id: string, averageAgeDays: number, count = 3) => ({
      id,
      name: id,
      pipeline: { id: 'p', name: 'Sales' },
      probability: 10,
      count,
      amount: '1.00',
      weighted: '1.00',
      averageAgeDays,
    });
    const source = (name: string, leads: number, converted: number) => ({
      source: name,
      leads,
      qualified: converted,
      converted,
      won: 0,
      wonAmount: '0.00',
    });
    const found = find({
      pipeline: {
        currency: 'USD',
        count: 8,
        amount: '3.00',
        weighted: '3.00',
        unpriced: 0,
        averageAgeDays: 20,
        stages: [stage('New', 10), stage('Proposal', 40), stage('Old', 90, 2)],
      },
      leads: {
        period,
        comparison: null,
        currency: 'USD',
        funnel: [
          { step: 'created', count: 20, previous: null },
          { step: 'converted', count: 4, previous: null },
        ],
        disqualified: 0,
        sources: [
          source('Website', 12, 1),
          source('Referral', 6, 3),
          source('Event', 2, 2),
        ],
        otherLeads: 0,
      },
    });
    expect(found.map(({ text }) => text)).toEqual([
      'Deals in Proposal are 40 days old on average, against 20 for all open deals.',
      'Referral leads convert at 50%, against 20% for all leads.',
    ]);
  });
});

describe('key numbers', () => {
  it('shows a dash, not zero, when there is nothing to measure', () => {
    const empty = summary({
      current: {
        ...totals,
        wonAmount: '0.00',
        wonCount: 0,
        lostCount: 0,
        winRate: null,
        averageAmount: null,
        cycleDays: null,
      },
    });
    expect(kpis.winRate.read(empty, format)).toMatchObject({
      value: '—',
      detail: 'No deals closed',
      change: null,
      records: undefined,
    });
    expect(kpis.averageDeal.read(empty, format)?.value).toBe('—');
    expect(kpis.salesCycle.read(empty, format)?.value).toBe('—');
    expect(kpis.won.read(empty, format)?.value).toBe('$0');
  });
  it('has no value without the grant and no change for a snapshot', () => {
    expect(kpis.newLeads.read(summary(), format)).toBeNull();
    expect(kpis.openPipeline.read(summary(), format)).toMatchObject({
      value: '$10',
      change: null,
    });
  });
});
