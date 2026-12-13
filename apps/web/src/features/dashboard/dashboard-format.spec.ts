import { describe, expect, it } from 'vitest';
import {
  amountFormat,
  periodText,
  pointChange,
  relativeChange,
  shortDay,
} from './dashboard-format';

describe('dashboard amounts', () => {
  it('shortens only from a million and keeps cents in exact values', () => {
    const { short, full, axis } = amountFormat('en-US', 'USD');
    expect(short('281500.00')).toBe('$281,500');
    expect(short('1284000.00')).toBe('$1.28M');
    expect(full('28150.50')).toBe('$28,150.50');
    expect(full('28150.00')).toBe('$28,150');
    expect(axis(50_000)).toBe('$50K');
  });
  it('groups rupees in lakh', () => {
    const { short, full } = amountFormat('en-US', 'INR');
    expect(full('2480000.00')).toBe('₹24,80,000');
    expect(short('2480000.00')).toBe('₹24.8L');
  });
});

describe('dashboard changes', () => {
  it('gives growth as a percentage and handles a zero start', () => {
    expect(relativeChange(130, 100)).toEqual({ direction: 'up', text: '30%' });
    expect(relativeChange(50, 100)).toEqual({ direction: 'down', text: '50%' });
    expect(relativeChange(5, 5)).toEqual({
      direction: 'flat',
      text: 'No change',
    });
    expect(relativeChange(5, 0)).toEqual({
      direction: 'up',
      text: 'Up from zero',
    });
    expect(relativeChange(0, 0)?.direction).toBe('flat');
    expect(relativeChange(100_000, 1)?.text).toBe('over 999%');
  });
  it('gives rates in points and nothing without a comparison', () => {
    expect(pointChange(71.4, 85.7)).toEqual({
      direction: 'down',
      text: '14.3 pts',
    });
    expect(pointChange(null, 50)).toBeNull();
    expect(pointChange(50, null)).toBeNull();
    expect(relativeChange(5, undefined)).toBeNull();
  });
});

it('names the year of a day only when it is another one', () => {
  expect(shortDay('2026-12-07', '2026-12-14', 'en-US')).toBe('Dec 7');
  expect(shortDay('2025-12-07', '2026-12-14', 'en-US')).toBe('Dec 7, 2025');
});

it('writes a period without repeating the year', () => {
  expect(
    periodText({ from: '2026-11-14', to: '2026-12-13' }, 'en-US').replace(
      /\s/g,
      ' ',
    ),
  ).toBe('Nov 14 – Dec 13, 2026');
});
