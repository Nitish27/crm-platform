import { describe, expect, it } from 'vitest';
import {
  countText,
  inboxSummary,
  isOverTarget,
  targetText,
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

describe('inbox summary', () => {
  const counts = (first: number, over: number, due: number) => ({
    views: { mine: 0, unassigned: 0, open: 0, closed: 0 },
    queues: {
      first_touch: first,
      over_target: over,
      no_next_step: 0,
      follow_up_due: due,
    },
    statuses: { NEW: 0, ATTEMPTING: 0, CONNECTED: 0, QUALIFIED: 0 },
  });

  it('names the target as people say it', () => {
    expect(targetText(15)).toBe('15 minute');
    expect(targetText(60)).toBe('1 hour');
    expect(targetText(1440)).toBe('1 day');
    expect(targetText(45)).toBe('45 minute');
  });

  it('leaves out the parts that are zero', () => {
    expect(inboxSummary(counts(3, 1, 2), 60, 'en')).toBe(
      '3 of your leads wait for a first touch, 1 over the 1 hour target. 2 follow-ups due.',
    );
    expect(inboxSummary(counts(1, 0, 1), 60, 'en')).toBe(
      '1 of your leads waits for a first touch. 1 follow-up due.',
    );
    expect(inboxSummary(counts(0, 0, 4), 60, 'en')).toBe('4 follow-ups due.');
    expect(inboxSummary(counts(0, 0, 0), 60, 'en')).toBeNull();
    expect(inboxSummary(counts(1001, 0, 0), 60, 'en')).toBe(
      '1,000+ of your leads wait for a first touch.',
    );
  });
});
