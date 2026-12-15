import type { DashboardPeriod, DashboardSummary } from '@crm/contracts';

export type Currency = NonNullable<DashboardSummary['currency']>;

/** Formats amounts in one currency. Rupees group in lakh and crore. */
export function amountFormat(locale: string, currency: Currency | null) {
  const code = currency ?? 'USD';
  const local = currency === 'INR' ? 'en-IN' : locale;
  const format = (options: Intl.NumberFormatOptions) => {
    const formatter = new Intl.NumberFormat(local, {
      style: 'currency',
      currency: code,
      ...options,
    });
    return (value: number | string) => formatter.format(Number(value));
  };
  const whole = format({ maximumFractionDigits: 0 });
  const cents = format({});
  const compact = format({ notation: 'compact', maximumFractionDigits: 2 });
  return {
    /** Exact, with cents only when there are any. */
    full: (value: number | string) =>
      Number(value) % 1 ? cents(value) : whole(value),
    /** For headlines: whole units, and compact from a million up. */
    short: (value: number | string) =>
      Math.abs(Number(value)) < 1_000_000 ? whole(value) : compact(value),
    axis: format({ notation: 'compact', maximumFractionDigits: 1 }),
  };
}

export function percentText(value: number | null, locale: string) {
  return value === null
    ? '—'
    : new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(
        value,
      ) + '%';
}

/** "Nov 14 – Dec 13, 2026" for plain calendar days. */
export function periodText({ from, to }: DashboardPeriod, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).formatRange(new Date(from), new Date(to));
}

/** "Dec 7", with its year when that is not the current one. */
export const shortDay = (day: string, today: string, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  }).format(new Date(day));

/** The calendar day of a moment, as "Dec 7, 2026". */
export const dayOf = (moment: string, timeZone: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone }).format(
    new Date(moment),
  );

export type Change = { direction: 'up' | 'down' | 'flat'; text: string };

const direction = (difference: number) =>
  difference > 0 ? 'up' : difference < 0 ? 'down' : 'flat';

/** Growth as a percentage. From zero there is no percentage to give. */
export function relativeChange(
  current: number | null,
  previous: number | null | undefined,
): Change | null {
  if (current === null || previous === null || previous === undefined)
    return null;
  const difference = current - previous;
  if (!difference) return { direction: 'flat', text: 'No change' };
  if (!previous) return { direction: 'up', text: 'Up from zero' };
  const percent = Math.abs((difference / previous) * 100);
  const text =
    percent > 999
      ? 'over 999%'
      : `${percent < 1 ? percent.toFixed(1) : Math.round(percent)}%`;
  return { direction: direction(difference), text };
}

/** The difference between two rates, in percentage points. */
export function pointChange(
  current: number | null,
  previous: number | null | undefined,
): Change | null {
  if (current === null || previous === null || previous === undefined)
    return null;
  const difference = Math.round((current - previous) * 10) / 10;
  if (!difference) return { direction: 'flat', text: 'No change' };
  return {
    direction: direction(difference),
    text: `${Math.abs(difference)} pts`,
  };
}

export const countText = (locale: string, count: number) =>
  new Intl.NumberFormat(locale).format(count);

/** "1 deal" or "2,400 deals". */
export const plural = (
  locale: string,
  count: number,
  one: string,
  many = one + 's',
) => `${countText(locale, count)} ${count === 1 ? one : many}`;
