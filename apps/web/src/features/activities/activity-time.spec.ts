import { describe, expect, it } from 'vitest';
import {
  addDays,
  isoToZonedInput,
  periodRange,
  startOfZonedDay,
  zonedDay,
  zonedInputToIso,
} from './activity-time';

describe('activity time', () => {
  it("groups by the person's time zone across midnight", () => {
    const late = '2026-12-16T07:30:00.000Z';
    expect(zonedDay(late, 'America/Los_Angeles')).toBe('2026-12-15');
    expect(zonedDay(late, 'Asia/Kolkata')).toBe('2026-12-16');
    expect(zonedDay(late, 'UTC')).toBe('2026-12-16');
  });

  it('finds the instant a day starts, including on daylight-saving days', () => {
    expect(startOfZonedDay('2026-12-16', 'Asia/Kolkata')).toBe(
      '2026-12-15T18:30:00.000Z',
    );
    expect(startOfZonedDay('2026-03-08', 'America/Los_Angeles')).toBe(
      '2026-03-08T08:00:00.000Z',
    );
    expect(startOfZonedDay('2026-03-09', 'America/Los_Angeles')).toBe(
      '2026-03-09T07:00:00.000Z',
    );
  });

  it('round-trips a time typed in the person’s zone', () => {
    const iso = zonedInputToIso('2026-12-15T23:45', 'America/Los_Angeles');
    expect(iso).toBe('2026-12-16T07:45:00.000Z');
    expect(isoToZonedInput(iso, 'America/Los_Angeles')).toBe(
      '2026-12-15T23:45',
    );
    expect(isoToZonedInput(iso, 'Asia/Kolkata')).toBe('2026-12-16T13:15');
  });

  it('counts periods back from today in the person’s zone', () => {
    const now = new Date('2026-12-16T07:30:00.000Z');
    expect(periodRange('today', now, 'America/Los_Angeles')).toEqual({
      from: '2026-12-15T08:00:00.000Z',
    });
    expect(periodRange('7d', now, 'America/Los_Angeles')).toEqual({
      from: '2026-12-09T08:00:00.000Z',
    });
    expect(periodRange('30d', now, 'UTC')).toEqual({
      from: '2026-11-17T00:00:00.000Z',
    });
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
