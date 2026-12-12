import { dayBounds, localDay } from './workspace-day.js';

describe('workspace calendar days', () => {
  it('uses the workspace time zone on both sides of midnight', () => {
    const instant = new Date('2027-03-01T20:00:00.000Z');
    expect(localDay('UTC', instant)).toBe('2027-03-01');
    expect(localDay('Asia/Kolkata', instant)).toBe('2027-03-02');
    expect(localDay('America/Los_Angeles', instant)).toBe('2027-03-01');
  });

  it.each([
    ['UTC', '2027-03-01T00:00:00.000Z', 24],
    ['Asia/Kolkata', '2027-02-28T18:30:00.000Z', 24],
    ['Pacific/Kiritimati', '2027-02-28T10:00:00.000Z', 24],
    ['Etc/GMT+12', '2027-03-01T12:00:00.000Z', 24],
  ])('finds the exact day in %s', (timeZone, start, hours) => {
    const { gte, lt } = dayBounds(timeZone, '2027-03-01');
    expect(gte.toISOString()).toBe(start);
    expect(lt.getTime() - gte.getTime()).toBe(hours * 60 * 60 * 1000);
  });

  it('keeps short and long days when clocks change', () => {
    const hours = (day: string) => {
      const { gte, lt } = dayBounds('America/New_York', day);
      return (lt.getTime() - gte.getTime()) / (60 * 60 * 1000);
    };
    expect(hours('2027-03-14')).toBe(23);
    expect(hours('2027-11-07')).toBe(25);
  });
});
