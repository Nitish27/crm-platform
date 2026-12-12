import type { SalesSignal, Today } from '@crm/contracts';

export function greeting(hour: number) {
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const plural = (count: number, one: string, many = one + 's') =>
  `${count} ${count === 1 ? one : many}`;

/** One sentence that says how much there is to do today. */
export function summarize({ tasks, deals, meetings }: Today) {
  const due = tasks ? tasks.overdueCount + tasks.todayCount : 0;
  const parts = [
    ...(due ? [`${plural(due, 'task')} to do`] : []),
    ...(meetings?.length ? [plural(meetings.length, 'meeting')] : []),
    ...(deals?.total
      ? [
          plural(
            deals.total,
            'deal that needs attention',
            'deals that need attention',
          ),
        ]
      : []),
  ];
  if (!parts.length) return 'Nothing needs your attention right now.';
  return new Intl.ListFormat('en', { type: 'conjunction' }).format(parts) + '.';
}

const signalLabels: Record<SalesSignal, string> = {
  OVERDUE_TASK: 'Overdue task',
  PAST_CLOSE_DATE: 'Close date passed',
  MISSING_CLOSE_DATE: 'No close date',
  MISSING_AMOUNT: 'No value set',
  UNASSIGNED: 'No owner',
  STALE: 'No recent change',
};
const DAY = 24 * 60 * 60 * 1000;

/** Explains why a deal is listed, for example "Close date passed Dec 10". */
export function signalText(
  signal: SalesSignal,
  deal: { expectedCloseDate: string | null; updatedAt: string },
  today: string,
  shortDate: (value: string) => string,
) {
  if (signal === 'PAST_CLOSE_DATE' && deal.expectedCloseDate)
    return `Close date passed ${shortDate(deal.expectedCloseDate)}`;
  if (signal === 'STALE') {
    const days = Math.floor(
      (new Date(today).getTime() - new Date(deal.updatedAt).getTime()) / DAY,
    );
    return `No change in ${Math.max(days, 14)} days`;
  }
  return signalLabels[signal];
}
