import { describe, expect, it } from 'vitest';
import { splitName } from '../../features/crm/new-record';
import { matchesWords, parseCreate } from './command-results';

describe('search results', () => {
  it('matches every typed word in any order', () => {
    expect(matchesWords('Go to Sales', 'sales go')).toBe(true);
    expect(matchesWords('Go to Sales', 'sales deals')).toBe(false);
  });

  it('reads a create request and keeps the typed name', () => {
    expect(parseCreate('new contact Dana Wells')).toEqual({
      kind: 'contact',
      name: 'Dana Wells',
    });
    expect(parseCreate('Add DEAL')).toEqual({ kind: 'deal', name: '' });
    expect(parseCreate('newcontact Dana')).toBeNull();
    expect(parseCreate('Contact lenses')).toBeNull();
  });

  it('splits a full name into first and last names', () => {
    expect(splitName('  Dana  Maria Wells ')).toEqual({
      firstName: 'Dana Maria',
      lastName: 'Wells',
    });
    expect(splitName('Cher')).toEqual({ firstName: 'Cher', lastName: '' });
    expect(splitName()).toEqual({ firstName: '', lastName: '' });
  });
});
