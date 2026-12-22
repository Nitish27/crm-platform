import { describe, expect, it } from 'vitest';
import {
  countText,
  isOverTarget,
  lastTouchText,
  leadName,
  waitText,
} from './lead-format';

describe('lead wording', () => {
  it('writes waits as speech', () => {
    expect(waitText(0)).toBe('0 min');
    expect(waitText(6)).toBe('6 min');
    expect(waitText(60)).toBe('1 h');
    expect(waitText(84)).toBe('1 h 24 min');
    expect(waitText(4320)).toBe('3 d');
    expect(waitText(10080)).toBe('7 d');
    expect(waitText(10081)).toBeNull();
  });

  it('names a lead without a name', () => {
    const blank = { firstName: '', lastName: '', email: '', phone: '' };
    expect(leadName({ ...blank, firstName: 'Dana', lastName: 'Wells' })).toBe(
      'Dana Wells',
    );
    expect(leadName({ ...blank, email: 'dana@example.test' })).toBe(
      'dana@example.test',
    );
    expect(leadName({ ...blank, phone: '+1 555 0100' })).toBe('+1 555 0100');
    expect(leadName(blank)).toBe('Unnamed lead');
  });

  it('caps counts', () => {
    expect(countText(12, 'en')).toBe('12');
    expect(countText(1000, 'en')).toBe('1,000');
    expect(countText(1001, 'en')).toBe('1,000+');
  });

  it('tells when a new lead is over its target', () => {
    const now = new Date('2026-12-22T12:00:00.000Z');
    const lead = (status: 'NEW' | 'ATTEMPTING', minutes: number) => ({
      status,
      createdAt: new Date(now.getTime() - minutes * 60_000).toISOString(),
    });
    expect(isOverTarget(lead('NEW', 61), now, 60)).toBe(true);
    expect(isOverTarget(lead('NEW', 59), now, 60)).toBe(false);
    expect(isOverTarget(lead('ATTEMPTING', 600), now, 60)).toBe(false);
  });

  it('describes the last touch', () => {
    const at = '2026-12-22T12:00:00.000Z';
    expect(
      lastTouchText({
        kind: 'CALL',
        outcome: 'NO_ANSWER',
        direction: 'OUTBOUND',
        occurredAt: at,
      }),
    ).toBe('Call · No answer');
    expect(
      lastTouchText({
        kind: 'MEETING',
        outcome: 'HELD',
        direction: null,
        occurredAt: at,
      }),
    ).toBe('Meeting · Held');
    expect(
      lastTouchText({
        kind: 'MEETING',
        outcome: null,
        direction: null,
        occurredAt: at,
      }),
    ).toBe('Meeting');
  });
});
