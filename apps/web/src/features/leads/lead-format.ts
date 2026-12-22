import {
  ACTIVITY_OUTCOME_LABELS,
  ACTIVITY_LABELS,
  MAX_LEAD_COUNT,
  type LeadView,
} from '@crm/contracts';

const DAY = 24 * 60;
const WEEK = 7 * DAY;

/**
 * How long a lead has waited, as people say it: "6 min", "1 h 24 min",
 * "3 d". Past a week it returns null, and the caller shows the date.
 */
export function waitText(minutes: number): string | null {
  const whole = Math.max(0, Math.floor(minutes));
  if (whole > WEEK) return null;
  if (whole < 60) return `${whole} min`;
  if (whole < DAY) {
    const rest = whole % 60;
    const hours = `${Math.floor(whole / 60)} h`;
    return rest ? `${hours} ${rest} min` : hours;
  }
  return `${Math.floor(whole / DAY)} d`;
}

/** A New lead older than the workspace's response target. */
export function isOverTarget(
  lead: Pick<LeadView, 'status' | 'createdAt'>,
  now: Date,
  targetMinutes: number,
): boolean {
  return (
    lead.status === 'NEW' &&
    now.getTime() - Date.parse(lead.createdAt) > targetMinutes * 60_000
  );
}

/** "Call · No answer", "Meeting · Held", or the kind alone. */
export function lastTouchText(
  touch: NonNullable<LeadView['lastTouch']>,
): string {
  const kind = ACTIVITY_LABELS[touch.kind];
  return touch.outcome
    ? `${kind} · ${ACTIVITY_OUTCOME_LABELS[touch.outcome]}`
    : kind;
}

/** The full name, else the email, else the phone. */
export function leadName(
  lead: Pick<LeadView, 'firstName' | 'lastName' | 'email' | 'phone'>,
): string {
  const name = `${lead.firstName} ${lead.lastName}`.trim();
  return name || lead.email || lead.phone || 'Unnamed lead';
}

/** Counts stop past MAX_LEAD_COUNT, so larger numbers read "1,000+". */
export function countText(count: number, locale: string): string {
  const format = new Intl.NumberFormat(locale);
  return count > MAX_LEAD_COUNT
    ? `${format.format(MAX_LEAD_COUNT)}+`
    : format.format(count);
}
