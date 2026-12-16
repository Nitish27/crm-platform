import { describe, expect, it } from 'vitest';
import { feedQuery, parseActivitySearch } from './activity-search';

const member = '00000000-0000-4000-8000-000000000007';

describe('activity search', () => {
  it('keeps what the page understands and drops the rest', () => {
    expect(
      parseActivitySearch({
        type: 'CALL',
        people: member,
        record: 'deal',
        period: '7d',
        outcome: 'NO_ANSWER',
        view: 'detailed',
        activity: member,
        sort: 'oldest',
      }),
    ).toEqual({
      type: 'CALL',
      people: member,
      record: 'deal',
      period: '7d',
      outcome: 'NO_ANSWER',
      view: 'detailed',
      activity: member,
    });
    expect(
      parseActivitySearch({
        type: 'EMAIL',
        people: 'everyone',
        period: '1y',
        view: 'grid',
      }),
    ).toEqual({});
  });

  it('turns the address into the feed request', () => {
    const now = new Date('2026-12-16T07:30:00.000Z');
    expect(
      feedQuery(
        {
          type: 'CALL',
          people: 'me',
          record: 'deal',
          period: 'today',
          outcome: 'BUSY',
        },
        'America/Los_Angeles',
        now,
      ),
    ).toEqual({
      kind: 'CALL',
      author: 'me',
      recordType: 'deal',
      from: '2026-12-15T08:00:00.000Z',
      outcome: 'BUSY',
    });
    expect(feedQuery({ view: 'compact' }, 'UTC', now)).toEqual({});
  });
});
