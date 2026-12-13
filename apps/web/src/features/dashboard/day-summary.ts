import type { Today } from '@crm/contracts';
import { plural } from './dashboard-format';

/** One sentence that says how much there is to do today. */
export function summarizeDay(
  { tasks, deals, meetings }: Today,
  locale: string,
) {
  const due = tasks ? tasks.overdueCount + tasks.todayCount : 0;
  const parts = [
    ...(due ? [`${plural(locale, due, 'task')} to do`] : []),
    ...(meetings?.length ? [plural(locale, meetings.length, 'meeting')] : []),
    ...(deals?.total
      ? [
          plural(
            locale,
            deals.total,
            'deal that needs attention',
            'deals that need attention',
          ),
        ]
      : []),
  ];
  if (!parts.length) return 'Nothing needs your attention right now.';
  return `Today: ${new Intl.ListFormat('en', { type: 'conjunction' }).format(parts)}.`;
}
