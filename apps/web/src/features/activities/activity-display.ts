import {
  Paperclip,
  Phone,
  SquareCheck,
  StickyNote,
  Tag,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { ActivityKind, ActivityView } from '@crm/contracts';
import { amountFormat } from '../dashboard/dashboard-format';
import { addDays } from './activity-time';

/** Helpers the feed, rows, panel and drawer share. */

export const kindIcons: Record<ActivityKind, LucideIcon> = {
  CALL: Phone,
  MEETING: Users,
  NOTE: StickyNote,
  TASK: SquareCheck,
  FILE: Paperclip,
  TAG: Tag,
};

/** Who added an entry, as people should read it. */
export function authorName(
  activity: Pick<ActivityView, 'author' | 'source'>,
  me: string,
): string {
  if (activity.source === 'AUTOMATION') return 'Automation';
  if (!activity.author) return 'A teammate';
  return activity.author.membershipId === me ? 'You' : activity.author.name;
}

/** "Maya Chen" becomes "Maya C." where room is short. */
export function shortName(name: string): string {
  const [first, ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${Array.from(last)[0]}.` : (first ?? name);
}

export const rowButtonId = (id: string) => `activity-open-${id}`;
export const removeButtonId = (id: string) => `activity-delete-${id}`;

export const editable = (activity: ActivityView) =>
  activity.kind === 'NOTE' ||
  activity.kind === 'CALL' ||
  activity.kind === 'MEETING';

export function recordText(record: ActivityView['record'], locale: string) {
  const amount = record.deal?.amount;
  return amount
    ? `${record.name} · ${amountFormat(locale, record.deal!.currency).full(amount)}`
    : record.name;
}

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** The heading and the quieter date beside it, as in "Today · Wednesday, 16 December". */
export function dayLabels(
  day: string,
  today: string,
  locale: string,
): [string, string] {
  const date = new Date(day + 'T00:00:00.000Z');
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options }).format(
      date,
    );
  const year =
    day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' as const };
  const full = format({
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...year,
  });
  if (day === today) return ['Today', full];
  if (day === addDays(today, -1)) return ['Yesterday', full];
  if (day > addDays(today, -7))
    return [
      format({ weekday: 'long' }),
      format({ day: 'numeric', month: 'long' }),
    ];
  return [full, ''];
}
