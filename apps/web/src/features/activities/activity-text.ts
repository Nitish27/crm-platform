import {
  MAX_ACTIVITY_COUNT,
  type ActivityOutcome,
  type ActivityView,
} from '@crm/contracts';
import type { BadgeTone } from '@crm/ui';

/** The verb after the author's name, as in "Maya Chen logged a call". */
export function activitySentence(activity: ActivityView): string {
  switch (activity.kind) {
    case 'CALL':
      return 'logged a call';
    case 'MEETING':
      return 'logged a meeting';
    case 'NOTE':
      return 'added a note';
    case 'FILE':
      return 'uploaded a file';
    case 'TAG':
      return 'added a tag';
    case 'TASK':
      return activity.completedAt ? 'completed a task' : 'created a task';
  }
}

const tones: Record<ActivityOutcome, BadgeTone> = {
  CONNECTED: 'success',
  HELD: 'success',
  LEFT_VOICEMAIL: 'warning',
  RESCHEDULED: 'warning',
  NO_SHOW: 'error',
  CANCELLED: 'error',
  WRONG_NUMBER: 'error',
  NO_ANSWER: 'neutral',
  BUSY: 'neutral',
};
export const outcomeTone = (outcome: ActivityOutcome): BadgeTone =>
  tones[outcome];

/** Counts stop past MAX_ACTIVITY_COUNT, so larger numbers read "1,000+". */
export function countText(count: number, locale: string): string {
  const format = new Intl.NumberFormat(locale);
  return count > MAX_ACTIVITY_COUNT
    ? `${format.format(MAX_ACTIVITY_COUNT)}+`
    : format.format(count);
}

/** Logged more than a minute after it happened. */
export const loggedLater = (activity: ActivityView): boolean =>
  Date.parse(activity.createdAt) - Date.parse(activity.occurredAt) > 60_000;

export function durationText(minutes: number): string {
  if (minutes === 0) return 'Under a minute';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}
