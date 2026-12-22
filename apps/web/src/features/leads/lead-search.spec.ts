import { describe, expect, it } from 'vitest';
import { parseLeadSearch, resolveLeadSearch } from './lead-search';

describe('leads address', () => {
  it("keeps Home's links", () => {
    expect(parseLeadSearch({ owner: 'unassigned', status: 'NEW' })).toEqual({
      view: 'unassigned',
      status: 'NEW',
    });
    expect(parseLeadSearch({ owner: 'mine' })).toEqual({ view: 'mine' });
    expect(parseLeadSearch({ owner: 'mine', view: 'closed' })).toEqual({
      view: 'closed',
    });
  });

  it('drops unknown values', () => {
    const search = parseLeadSearch({
      view: 'x',
      queue: 'later',
      sort: 'random',
      layout: 'grid',
      lead: 'not-an-id',
      status: 'WORKING',
    });
    expect(search).toEqual({});
    expect(resolveLeadSearch(search)).toEqual({
      view: 'mine',
      sort: 'attention',
      layout: 'list',
    });
  });

  it('keeps the chip, sort, layout and open lead', () => {
    const lead = '7d0f5a9e-1f2a-4b3c-8d4e-5f6a7b8c9d0e';
    expect(
      resolveLeadSearch(
        parseLeadSearch({
          view: 'open',
          queue: 'over_target',
          sort: 'newest',
          layout: 'board',
          lead,
          q: 'dana',
        }),
      ),
    ).toEqual({
      view: 'open',
      queue: 'over_target',
      sort: 'newest',
      layout: 'board',
      lead,
    });
  });
});
