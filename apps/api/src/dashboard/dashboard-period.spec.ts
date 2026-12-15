import { comparisonPeriod, resolvePeriod } from './dashboard-period.js';

const today = '2026-08-19';

describe('dashboard periods', () => {
  it.each([
    ['today', '2026-08-19', '2026-08-19'],
    ['yesterday', '2026-08-18', '2026-08-18'],
    ['last7', '2026-08-13', '2026-08-19'],
    ['last30', '2026-07-21', '2026-08-19'],
    ['last90', '2026-05-22', '2026-08-19'],
    ['this_month', '2026-08-01', '2026-08-19'],
    ['last_month', '2026-07-01', '2026-07-31'],
    ['this_quarter', '2026-07-01', '2026-08-19'],
    ['last_quarter', '2026-04-01', '2026-06-30'],
    ['this_year', '2026-01-01', '2026-08-19'],
  ] as const)('resolves %s from the workspace day', (range, from, to) => {
    expect(resolvePeriod({ range }, today)).toEqual({ from, to });
  });

  it('uses the chosen dates for a custom range', () => {
    expect(
      resolvePeriod(
        { range: 'custom', from: '2026-02-03', to: '2026-02-09' },
        today,
      ),
    ).toEqual({ from: '2026-02-03', to: '2026-02-09' });
  });

  it('crosses a year when the last month or quarter was in the last one', () => {
    expect(resolvePeriod({ range: 'last_month' }, '2027-01-05')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(resolvePeriod({ range: 'last_quarter' }, '2027-02-05')).toEqual({
      from: '2026-10-01',
      to: '2026-12-31',
    });
  });

  it.each([
    // The same number of days, ending the day before.
    ['period', '2026-08-01', '2026-08-19', '2026-07-13', '2026-07-31'],
    ['month', '2026-08-01', '2026-08-19', '2026-07-01', '2026-07-19'],
    ['quarter', '2026-08-01', '2026-08-19', '2026-05-01', '2026-05-19'],
    ['year', '2026-08-01', '2026-08-19', '2025-08-01', '2025-08-19'],
    // Whole months stay whole, whatever their length.
    ['month', '2026-04-01', '2026-04-30', '2026-03-01', '2026-03-31'],
    ['quarter', '2026-04-01', '2026-06-30', '2026-01-01', '2026-03-31'],
    ['year', '2028-02-01', '2028-02-29', '2027-02-01', '2027-02-28'],
    // A day that does not exist earlier falls back to the last one that does.
    ['month', '2026-03-30', '2026-03-30', '2026-02-28', '2026-02-28'],
  ] as const)(
    'compares %s for %s to %s',
    (compare, from, to, previousFrom, previousTo) => {
      expect(comparisonPeriod({ from, to }, compare)).toEqual({
        from: previousFrom,
        to: previousTo,
      });
    },
  );

  it('has no comparison when none is wanted', () => {
    expect(comparisonPeriod({ from: today, to: today }, 'none')).toBeNull();
  });
});
