import type { BadgeTone } from '@crm/ui';
import type { ActivityView, TaskSummary } from '@crm/contracts';
import { countText, plural, shortDay } from '../dashboard/dashboard-format';

const DAY = 24 * 60 * 60 * 1000;

/** Moves a calendar day, written YYYY-MM-DD, by whole days. */
export const addDays = (day: string, days: number) =>
  new Date(new Date(day).getTime() + days * DAY).toISOString().slice(0, 10);

type Due = Pick<ActivityView, 'dueDate' | 'status'>;

export function dueText(
  { dueDate, status }: Due,
  today: string,
  locale: string,
) {
  if (!dueDate) return null;
  const date = shortDay(dueDate, today, locale);
  if (status === 'DONE') return date;
  const days = Math.round(
    (new Date(dueDate).getTime() - new Date(today).getTime()) / DAY,
  );
  if (days < 0) return `${date}, ${plural(locale, -days, 'day')} late`;
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days > 7) return date;
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(dueDate));
}

export function dueTone({ dueDate, status }: Due, today: string): BadgeTone {
  if (!dueDate || status === 'DONE' || dueDate > today) return 'neutral';
  return dueDate < today ? 'error' : 'warning';
}

export function summaryText(
  { open, overdue, today }: TaskSummary['counts'],
  locale: string,
) {
  if (!open) return 'No open tasks.';
  const due = [
    ...(overdue ? [`${countText(locale, overdue)} overdue`] : []),
    ...(today ? [`${countText(locale, today)} due today`] : []),
  ];
  return `${due.join(' and ') || 'Nothing is due today'}. ${plural(locale, open, 'open task')}.`;
}
