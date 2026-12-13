import { expect, it } from 'vitest';
import type { Today } from '@crm/contracts';
import { summarizeDay } from './day-summary';
import { signalText } from './signals';

const today = (overdue: number, due: number, meetings: number, deals: number) =>
  ({
    date: '2026-12-14',
    tasks: { overdueCount: overdue, todayCount: due, items: [] },
    meetings: Array.from({ length: meetings }),
    deals: { total: deals, currency: null, items: [] },
  }) as unknown as Today;

it('counts only what exists and what the role can see', () => {
  expect(summarizeDay(today(2, 3, 2, 3), 'en')).toBe(
    'Today: 5 tasks to do, 2 meetings, and 3 deals that need attention.',
  );
  expect(summarizeDay(today(0, 1, 0, 1), 'en')).toBe(
    'Today: 1 task to do and 1 deal that needs attention.',
  );
  expect(
    summarizeDay(
      {
        date: '2026-12-14',
        tasks: null,
        deals: null,
        meetings: null,
      },
      'en',
    ),
  ).toBe('Nothing needs your attention right now.');
});

it('explains why a deal is listed', () => {
  const deal = {
    expectedCloseDate: '2026-12-10',
    updatedAt: '2026-11-28T09:00:00.000Z',
  };
  const text = (signal: Parameters<typeof signalText>[0]) =>
    signalText(signal, deal, '2026-12-14', 'en-US');
  expect(text('PAST_CLOSE_DATE')).toBe('Close date passed Dec 10');
  expect(text('STALE')).toBe('No change in 15 days');
  expect(text('MISSING_AMOUNT')).toBe('No value set');
});
