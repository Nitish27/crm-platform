import type {
  DashboardComparison,
  DashboardHorizon,
  DashboardPeriod,
  DashboardQuery,
} from '@crm/contracts';

// Calendar days are handled as UTC midnights, so no time zone can shift them.
const parse = (day: string) => new Date(`${day}T00:00:00.000Z`);
const format = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(day: string, count: number) {
  const date = parse(day);
  date.setUTCDate(date.getUTCDate() + count);
  return format(date);
}
const monthStart = (day: string, months = 0) => {
  const date = parse(day);
  return format(
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1)),
  );
};
const monthEnd = (day: string, months = 0) =>
  addDays(monthStart(day, months + 1), -1);
const quarterMonth = (day: string) => -(parse(day).getUTCMonth() % 3);

/** Moves by whole months and stays within the month it lands in. */
function addMonths(day: string, months: number) {
  const moved = addDays(monthStart(day, months), parse(day).getUTCDate() - 1);
  const last = monthEnd(day, months);
  return moved < last ? moved : last;
}

export const daysIn = ({ from, to }: DashboardPeriod) =>
  Math.round((parse(to).getTime() - parse(from).getTime()) / 86_400_000) + 1;

export function eachDay(period: DashboardPeriod) {
  return Array.from({ length: daysIn(period) }, (_, index) =>
    addDays(period.from, index),
  );
}

/** The first day of every month the period touches. */
export function monthsIn({ from, to }: DashboardPeriod) {
  const months: string[] = [];
  for (let month = monthStart(from); month <= to; month = monthStart(month, 1))
    months.push(month);
  return months;
}
export const monthOf = (day: string) => monthStart(day);
export const daysInMonth = (day: string) => parse(monthEnd(day)).getUTCDate();

export function resolvePeriod(
  { range, from, to }: Pick<DashboardQuery, 'range' | 'from' | 'to'>,
  today: string,
): DashboardPeriod {
  const since = (start: string) => ({ from: start, to: today });
  switch (range) {
    case 'today':
      return since(today);
    case 'yesterday': {
      const day = addDays(today, -1);
      return { from: day, to: day };
    }
    case 'last7':
      return since(addDays(today, -6));
    case 'last30':
      return since(addDays(today, -29));
    case 'last90':
      return since(addDays(today, -89));
    case 'this_month':
      return since(monthStart(today));
    case 'last_month':
      return { from: monthStart(today, -1), to: monthEnd(today, -1) };
    case 'this_quarter':
      return since(monthStart(today, quarterMonth(today)));
    case 'last_quarter': {
      const first = quarterMonth(today) - 3;
      return { from: monthStart(today, first), to: monthEnd(today, first + 2) };
    }
    case 'this_year':
      return since(today.slice(0, 4) + '-01-01');
    case 'custom':
      // The query schema requires both dates for a custom range.
      return { from: from ?? today, to: to ?? today };
  }
}

const monthsBack = { month: -1, quarter: -3, year: -12 } as const;

export function comparisonPeriod(
  period: DashboardPeriod,
  compare: DashboardComparison,
): DashboardPeriod | null {
  if (compare === 'none') return null;
  if (compare === 'period') {
    const to = addDays(period.from, -1);
    return { from: addDays(to, 1 - daysIn(period)), to };
  }
  const months = monthsBack[compare];
  const wholeMonths =
    period.from === monthStart(period.from) &&
    period.to === monthEnd(period.to);
  return {
    from: addMonths(period.from, months),
    to: wholeMonths
      ? monthEnd(period.to, months)
      : addMonths(period.to, months),
  };
}

/** The whole current month or quarter, because a forecast looks ahead. */
export function forecastPeriod(
  horizon: DashboardHorizon,
  today: string,
): DashboardPeriod {
  const first = horizon === 'quarter' ? quarterMonth(today) : 0;
  return {
    from: monthStart(today, first),
    to: monthEnd(today, horizon === 'quarter' ? first + 2 : 0),
  };
}
