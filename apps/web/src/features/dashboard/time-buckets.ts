import type { DashboardSummary } from '@crm/contracts';

export type Grouping = 'day' | 'week' | 'month';
type Deals = NonNullable<DashboardSummary['deals']>;

const parse = (day: string) => new Date(`${day}T00:00:00.000Z`);

/** Groupings that give between three and about ninety points. */
export function groupings(days: number): Grouping[] {
  const available: Grouping[] = [];
  if (days <= 92) available.push('day');
  if (days > 14) available.push('week');
  if (days > 60) available.push('month');
  return available;
}
export const defaultGrouping = (days: number): Grouping =>
  days <= 31 ? 'day' : days <= 120 ? 'week' : 'month';

/** Weeks start on Monday. The first and last group can be shorter. */
function groupKey(day: string, grouping: Grouping) {
  if (grouping === 'day') return day;
  if (grouping === 'month') return day.slice(0, 7);
  const date = parse(day);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

export type Bucket = {
  from: string;
  to: string;
  amount: number | null;
  target: number | null;
  previous: number | null;
  previousFrom: string | undefined;
  previousTo: string | undefined;
};

/**
 * Groups daily won value. The earlier period lines up by position, so its
 * first day sits under the first day of this one. Days after today are empty.
 */
export function bucketDeals(
  { days, previousDays }: Pick<Deals, 'days' | 'previousDays'>,
  grouping: Grouping,
  cumulative: boolean,
  today: string,
): Bucket[] {
  const groups: { from: number; to: number }[] = [];
  days.forEach(({ date }, index) => {
    const last = groups.at(-1);
    const before = days[index - 1];
    if (
      last &&
      before &&
      groupKey(before.date, grouping) === groupKey(date, grouping)
    )
      last.to = index;
    else groups.push({ from: index, to: index });
  });
  const running = { amount: 0, target: 0, previous: 0 };
  return groups.map(({ from, to }, index) => {
    const current = days.slice(from, to + 1);
    // Periods can differ by a few days. The last group takes the remainder.
    const earlier = previousDays.slice(
      from,
      index === groups.length - 1 ? undefined : to + 1,
    );
    const add = (key: keyof typeof running, values: (string | null)[]) => {
      const sum = values.reduce((total, value) => total + Number(value), 0);
      running[key] += sum;
      return cumulative ? running[key] : sum;
    };
    const amount = add(
      'amount',
      current.map((day) => day.amount),
    );
    const target = add(
      'target',
      current.map((day) => day.target),
    );
    const previous = add(
      'previous',
      earlier.map((day) => day.amount),
    );
    return {
      from: current[0]!.date,
      to: current.at(-1)!.date,
      amount: current[0]!.date > today ? null : amount,
      target: current[0]!.target === null ? null : target,
      previous: earlier.length ? previous : null,
      previousFrom: earlier[0]?.date,
      previousTo: earlier.at(-1)?.date,
    };
  });
}

/** Sums daily values into at most `count` even groups for a sparkline. */
export function sparkValues(values: number[], count = 15) {
  const size = Math.max(1, Math.ceil(values.length / count));
  const groups: number[] = [];
  // Counting from the end keeps the newest group complete.
  for (let end = values.length; end > 0; end -= size)
    groups.unshift(
      values
        .slice(Math.max(0, end - size), end)
        .reduce((sum, value) => sum + value, 0),
    );
  return groups;
}
