import { describe, expect, it } from 'vitest';
import { bucketDeals, groupings, sparkValues } from './time-buckets';

const DAY = 24 * 60 * 60 * 1000;
const days = (from: string, values: number[], target: string | null = null) =>
  values.map((value, index) => ({
    date: new Date(Date.parse(from) + index * DAY).toISOString().slice(0, 10),
    amount: value.toFixed(2),
    count: value ? 1 : 0,
    lost: 0,
    target,
  }));
const ones = (count: number) => Array.from({ length: count }, () => 1);

describe('deal buckets', () => {
  it('groups by calendar week from Monday with short ends', () => {
    // 2026-03-01 is a Sunday.
    const buckets = bucketDeals(
      { days: days('2026-03-01', ones(10), '2.00'), previousDays: [] },
      'week',
      false,
      '2026-12-13',
    );
    expect(
      buckets.map(({ from, to, amount, target }) => [from, to, amount, target]),
    ).toEqual([
      ['2026-03-01', '2026-03-01', 1, 2],
      ['2026-03-02', '2026-03-08', 7, 14],
      ['2026-03-09', '2026-03-10', 2, 4],
    ]);
    expect(buckets[0]!.previous).toBeNull();
  });

  it('keeps every earlier day when the earlier period is longer', () => {
    const buckets = bucketDeals(
      {
        days: days('2026-02-01', ones(28)),
        previousDays: days('2026-01-01', ones(31)),
      },
      'day',
      true,
      '2026-12-13',
    );
    expect(buckets.at(-1)).toMatchObject({
      amount: 28,
      previous: 31,
      previousFrom: '2026-01-28',
      previousTo: '2026-01-31',
      target: null,
    });
  });

  it('adds up month by month and leaves future days empty', () => {
    const buckets = bucketDeals(
      { days: days('2026-03-30', ones(4), '1.00'), previousDays: [] },
      'month',
      true,
      '2026-03-31',
    );
    expect(buckets.map(({ amount, target }) => [amount, target])).toEqual([
      [2, 2],
      [null, 4],
    ]);
  });

  it('offers only groupings that suit the length', () => {
    expect(groupings(1)).toEqual(['day']);
    expect(groupings(30)).toEqual(['day', 'week']);
    expect(groupings(90)).toEqual(['day', 'week', 'month']);
    expect(groupings(366)).toEqual(['week', 'month']);
  });
});

it('keeps the total when a sparkline groups days', () => {
  const values = sparkValues(ones(31), 15);
  expect(values.length).toBeLessThanOrEqual(15);
  expect(values.reduce((sum, value) => sum + value, 0)).toBe(31);
});
