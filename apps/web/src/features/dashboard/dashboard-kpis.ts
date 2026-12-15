import type {
  DashboardKpi,
  DashboardRecordSet,
  DashboardSummary,
} from '@crm/contracts';
import {
  countText,
  percentText,
  plural,
  pointChange,
  relativeChange,
  type amountFormat,
  type Change,
} from './dashboard-format';
import { sparkValues } from './time-buckets';

type Deals = NonNullable<DashboardSummary['deals']>;
type Leads = NonNullable<DashboardSummary['leads']>;
type Tasks = NonNullable<DashboardSummary['tasks']>;
export type KpiFormat = {
  amount: ReturnType<typeof amountFormat>;
  locale: string;
};
export type KpiReading = {
  value: string;
  /** The exact value, when the shown one is shortened. */
  exact?: string | undefined;
  detail: string;
  change: Change | null;
  values?: number[];
  /** The records this number counts, if there are any. */
  records?: DashboardRecordSet | undefined;
};
type KpiDefinition = {
  label: string;
  definition: string;
  /** Which direction is good news. Missing when a change proves neither. */
  better?: 'up' | 'down';
  read: (summary: DashboardSummary, format: KpiFormat) => KpiReading | null;
};

const fromDeals =
  (read: (deals: Deals, format: KpiFormat) => KpiReading) =>
  ({ deals }: DashboardSummary, format: KpiFormat) =>
    deals && read(deals, format);
const fromLeads =
  (read: (leads: Leads, format: KpiFormat) => KpiReading) =>
  ({ leads }: DashboardSummary, format: KpiFormat) =>
    leads && read(leads, format);
const fromTasks =
  (read: (tasks: Tasks, format: KpiFormat) => KpiReading) =>
  ({ tasks }: DashboardSummary, format: KpiFormat) =>
    tasks && read(tasks, format);

const money = (value: string, { amount }: KpiFormat) => ({
  value: amount.short(value),
  exact:
    amount.short(value) === amount.full(value) ? undefined : amount.full(value),
});

export const kpis: Record<DashboardKpi, KpiDefinition> = {
  won: {
    label: 'Won value',
    definition:
      'The total value of deals won in this period, by the day they closed. Deals without a value add nothing. This is not accounting revenue.',
    better: 'up',
    read: fromDeals(({ current, previous, days }, format) => ({
      ...money(current.wonAmount, format),
      detail: plural(format.locale, current.wonCount, 'deal'),
      change: relativeChange(
        Number(current.wonAmount),
        previous && Number(previous.wonAmount),
      ),
      values: sparkValues(days.map(({ amount }) => Number(amount))),
      records: current.wonCount ? 'won' : undefined,
    })),
  },
  winRate: {
    label: 'Win rate',
    definition:
      'Won deals divided by all deals won or lost in this period. Open deals do not count.',
    better: 'up',
    read: fromDeals(({ current, previous }, { locale }) => ({
      value: percentText(current.winRate, locale),
      detail:
        current.winRate === null
          ? 'No deals closed'
          : `${countText(locale, current.wonCount)} won, ${countText(locale, current.lostCount)} lost`,
      change: pointChange(current.winRate, previous?.winRate),
      records: current.wonCount ? 'won' : undefined,
    })),
  },
  openPipeline: {
    label: 'Open pipeline',
    definition:
      'The total value of all open deals right now. It does not depend on the period, and earlier values are not kept, so it has no change.',
    better: 'up',
    read: fromDeals(({ open }, format) => ({
      ...money(open.amount, format),
      detail: `${plural(format.locale, open.count, 'deal')}${open.unpriced ? `, ${countText(format.locale, open.unpriced)} with no value` : ''}`,
      change: null,
      records: open.count ? 'open' : undefined,
    })),
  },
  weightedPipeline: {
    label: 'Weighted pipeline',
    definition:
      'Each open deal’s value times the win chance of its stage, added up. It is as of now and does not depend on the period.',
    better: 'up',
    read: fromDeals(({ open }, format) => ({
      ...money(open.weighted, format),
      detail: Number(open.amount)
        ? `${Math.round((Number(open.weighted) / Number(open.amount)) * 100)}% of open value`
        : 'No open value',
      change: null,
      records: open.count ? 'open' : undefined,
    })),
  },
  averageDeal: {
    label: 'Average won deal',
    definition:
      'Won value divided by the number of won deals that have a value.',
    better: 'up',
    read: fromDeals(({ current, previous }, format) => {
      const priced = current.wonCount - current.wonUnpriced;
      return {
        ...(current.averageAmount === null
          ? { value: '—' }
          : money(current.averageAmount, format)),
        detail: priced
          ? `From ${plural(format.locale, priced, 'deal')}`
          : 'No deals won',
        change: relativeChange(
          current.averageAmount === null ? null : Number(current.averageAmount),
          previous?.averageAmount ? Number(previous.averageAmount) : null,
        ),
        records: current.wonCount ? 'won' : undefined,
      };
    }),
  },
  salesCycle: {
    label: 'Sales cycle',
    definition:
      'The average number of days from adding a deal to winning it. Deals added as already won are left out.',
    better: 'down',
    read: fromDeals(({ current, previous }, { locale }) => ({
      value:
        current.cycleDays === null
          ? '—'
          : `${new Intl.NumberFormat(locale, { maximumFractionDigits: current.cycleDays < 10 ? 1 : 0 }).format(current.cycleDays)} days`,
      detail:
        current.cycleDays === null
          ? 'No deals to measure'
          : 'From added to won',
      change: relativeChange(current.cycleDays, previous?.cycleDays),
      records: current.wonCount ? 'won' : undefined,
    })),
  },
  lostDeals: {
    label: 'Lost deals',
    definition: 'Deals marked lost in this period, by the day they closed.',
    better: 'down',
    read: fromDeals(({ current, previous, days }, { locale }) => ({
      value: countText(locale, current.lostCount),
      detail: `Of ${countText(locale, current.wonCount + current.lostCount)} closed`,
      change: relativeChange(current.lostCount, previous?.lostCount),
      values: sparkValues(days.map(({ lost }) => lost)),
      records: current.lostCount ? 'lost' : undefined,
    })),
  },
  newLeads: {
    label: 'New leads',
    definition: 'Leads added in this period.',
    better: 'up',
    read: fromLeads(({ current, previous, days }, { locale }) => ({
      value: countText(locale, current.created),
      detail: `${countText(locale, current.converted)} converted so far`,
      change: relativeChange(current.created, previous?.created),
      values: sparkValues(days.map(({ count }) => count)),
      records: current.created ? 'created' : undefined,
    })),
  },
  leadConversion: {
    label: 'Lead conversion',
    definition:
      'Of the leads added in this period, the share converted to a contact so far. Recent leads have had less time, so this usually rises later.',
    // Earlier leads have had longer to convert, so a drop is not bad news.
    read: fromLeads(({ current, previous }, { locale }) => ({
      value: percentText(current.conversionRate, locale),
      detail: current.created
        ? `${countText(locale, current.converted)} of ${plural(locale, current.created, 'lead')}`
        : 'No new leads',
      change: pointChange(current.conversionRate, previous?.conversionRate),
      records: current.converted ? 'converted' : undefined,
    })),
  },
  tasksCompleted: {
    label: 'Tasks completed',
    definition: 'Tasks finished in this period, counted for their assignee.',
    better: 'up',
    read: fromTasks(({ completed, previousCompleted }, { locale }) => ({
      value: countText(locale, completed),
      detail: 'In this period',
      change: relativeChange(completed, previousCompleted),
    })),
  },
  overdueTasks: {
    label: 'Overdue tasks',
    definition:
      'Open tasks with a due date before today. It is as of now and does not depend on the period.',
    better: 'down',
    read: fromTasks(({ overdue }, { locale }) => ({
      value: countText(locale, overdue),
      detail: overdue ? 'Open and past due' : 'Nothing is late',
      change: null,
    })),
  },
};
