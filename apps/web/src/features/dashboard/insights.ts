import type {
  DashboardAttention,
  DashboardLeads,
  DashboardPipeline,
  DashboardRecordsQuery,
  DashboardSummary,
  DashboardTeam,
  SalesSignal,
} from '@crm/contracts';
import { percentText, plural, type amountFormat } from './dashboard-format';

export type InsightRecords = Pick<DashboardRecordsQuery, 'set'> &
  Partial<Pick<DashboardRecordsQuery, 'stageId' | 'source'>> & {
    title: string;
  };
export type Insight = {
  id: string;
  tone: 'good' | 'bad' | 'neutral';
  text: string;
  action?:
    | { label: string; records: InsightRecords }
    | { label: string; signal: SalesSignal };
};
export type InsightData = {
  summary?: DashboardSummary | undefined;
  pipeline?: DashboardPipeline | undefined;
  leads?: DashboardLeads | undefined;
  team?: DashboardTeam | undefined;
  attention?: DashboardAttention | undefined;
};
const MAX_INSIGHTS = 4;

/** The rules, in the words the page shows beside their results. */
export const insightRules = [
  'Won value is at least 5% above or below target.',
  'Win rate moved 5 points or more, with five or more closed deals in both periods.',
  'Open deals are past their close date.',
  'Deals in one stage are 1.5 times older than average, with three or more deals.',
  'One source converts 1.5 times better than all leads, with five or more leads.',
  'A member has three or more overdue tasks.',
];

/** Compares numbers already on the page. Small samples stay silent. */
export function findInsights(
  { summary, pipeline, leads, team, attention }: InsightData,
  {
    amount,
    locale,
  }: { amount: ReturnType<typeof amountFormat>; locale: string },
): Insight[] {
  const found: Insight[] = [];
  const deals = summary?.deals;
  if (deals?.target.status === 'set' && Number(deals.target.amount)) {
    const target = Number(deals.target.amount);
    const won = Number(deals.current.wonAmount);
    const ahead = won - target;
    if (Math.abs(ahead) / target >= 0.05)
      found.push({
        id: 'target',
        tone: ahead > 0 ? 'good' : 'bad',
        text: `Won value is ${amount.short(Math.abs(ahead))} ${ahead > 0 ? 'above' : 'below'} the target of ${amount.short(target)} for this period.`,
        ...(deals.current.wonCount
          ? {
              action: {
                label: 'See won deals',
                records: { set: 'won', title: 'Won deals' },
              },
            }
          : {}),
      });
  }
  const late = attention?.counts.PAST_CLOSE_DATE ?? 0;
  if (late)
    found.push({
      id: 'late',
      tone: 'bad',
      text: `${plural(locale, late, 'open deal is', 'open deals are')} past ${late === 1 ? 'its' : 'their'} close date.`,
      action: { label: 'Show them', signal: 'PAST_CLOSE_DATE' },
    });
  if (deals?.previous) {
    const { current, previous } = deals;
    const closed = (totals: typeof current) =>
      totals.wonCount + totals.lostCount;
    const change = (current.winRate ?? 0) - (previous.winRate ?? 0);
    if (
      closed(current) >= 5 &&
      closed(previous) >= 5 &&
      Math.abs(change) >= 5
    ) {
      const set = change < 0 && current.lostCount ? 'lost' : 'won';
      found.push({
        id: 'winRate',
        tone: change > 0 ? 'good' : 'bad',
        text: `Win rate ${change > 0 ? 'rose' : 'fell'} from ${percentText(previous.winRate, locale)} to ${percentText(current.winRate, locale)}.`,
        action: {
          label: `See ${set} deals`,
          records: { set, title: `${set === 'won' ? 'Won' : 'Lost'} deals` },
        },
      });
    }
  }
  const average = pipeline?.averageAgeDays ?? 0;
  const slow = pipeline?.stages
    .filter(
      ({ count, averageAgeDays }) =>
        count >= 3 && average > 0 && (averageAgeDays ?? 0) >= average * 1.5,
    )
    .sort((a, b) => (b.averageAgeDays ?? 0) - (a.averageAgeDays ?? 0))[0];
  if (slow)
    found.push({
      id: 'slow',
      tone: 'bad',
      text: `Deals in ${slow.name} are ${Math.round(slow.averageAgeDays ?? 0)} days old on average, against ${Math.round(average)} for all open deals.`,
      action: {
        label: 'See the deals',
        records: {
          set: 'open',
          stageId: slow.id,
          title: `Open deals in ${slow.name}`,
        },
      },
    });
  const created = leads?.funnel.find(({ step }) => step === 'created')?.count;
  const converted = leads?.funnel.find(
    ({ step }) => step === 'converted',
  )?.count;
  if (leads && created && converted) {
    const overall = converted / created;
    const best = leads.sources
      .filter(
        (source) =>
          source.source &&
          source.leads >= 5 &&
          source.converted >= 2 &&
          source.converted / source.leads >= overall * 1.5,
      )
      .sort((a, b) => b.converted / b.leads - a.converted / a.leads)[0];
    if (best)
      found.push({
        id: 'source',
        tone: 'good',
        text: `${best.source} leads convert at ${percentText((best.converted / best.leads) * 100, locale)}, against ${percentText(overall * 100, locale)} for all leads.`,
        action: {
          label: 'See the leads',
          records: {
            set: 'converted',
            source: best.source,
            title: `Converted leads from ${best.source}`,
          },
        },
      });
  }
  const busiest = team?.members
    .filter(({ overdueTasks }) => (overdueTasks ?? 0) >= 3)
    .sort((a, b) => (b.overdueTasks ?? 0) - (a.overdueTasks ?? 0))[0];
  if (busiest)
    found.push({
      id: 'overdue',
      tone: 'bad',
      text: `${busiest.name} has ${plural(locale, busiest.overdueTasks ?? 0, 'overdue task')}.`,
    });
  return found.slice(0, MAX_INSIGHTS);
}
