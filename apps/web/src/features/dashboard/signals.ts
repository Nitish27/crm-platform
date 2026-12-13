import type { SalesSignal } from '@crm/contracts';
import { shortDay } from './dashboard-format';

const DAY = 24 * 60 * 60 * 1000;

/** Each reason for attention, and the form that settles it. */
export const signals: Record<
  SalesSignal,
  {
    label: string;
    tone: 'error' | 'warning';
    fix?: { label: string; form: 'deal' | 'task' | 'owner' };
  }
> = {
  PAST_CLOSE_DATE: {
    label: 'Close date passed',
    tone: 'error',
    fix: { label: 'Update date', form: 'deal' },
  },
  OVERDUE_TASK: { label: 'Overdue task', tone: 'error' },
  STALE: {
    label: 'No recent change',
    tone: 'warning',
    fix: { label: 'Add task', form: 'task' },
  },
  MISSING_CLOSE_DATE: {
    label: 'No close date',
    tone: 'warning',
    fix: { label: 'Set date', form: 'deal' },
  },
  MISSING_AMOUNT: {
    label: 'No value set',
    tone: 'warning',
    fix: { label: 'Set value', form: 'deal' },
  },
  UNASSIGNED: {
    label: 'No owner',
    tone: 'warning',
    fix: { label: 'Assign owner', form: 'owner' },
  },
};

/** Explains why a deal is listed, for example "Close date passed Dec 10". */
export function signalText(
  signal: SalesSignal,
  deal: { expectedCloseDate: string | null; updatedAt: string },
  today: string,
  locale: string,
) {
  if (signal === 'PAST_CLOSE_DATE' && deal.expectedCloseDate)
    return `Close date passed ${shortDay(deal.expectedCloseDate, today, locale)}`;
  if (signal === 'STALE') {
    const days = Math.floor(
      (Date.parse(today) - Date.parse(deal.updatedAt)) / DAY,
    );
    return `No change in ${Math.max(days, 14)} days`;
  }
  return signals[signal].label;
}
