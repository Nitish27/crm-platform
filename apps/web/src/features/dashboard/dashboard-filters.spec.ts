import type { DashboardSettings, PermissionKey } from '@crm/contracts';
import { describe, expect, it } from 'vitest';
import { filtersOf, parseSearch, resolveQuery } from './dashboard-filters';
import {
  availableViews,
  currentView,
  kpisFor,
  layoutFor,
} from './dashboard-layout';

const teamId = '00000000-0000-4000-8000-000000000001';
const saved: DashboardSettings = {
  view: 'workspace',
  range: 'this_quarter',
  compare: 'year',
  layouts: {
    overview: [
      { id: 'funnel', size: 6 },
      { id: 'team', size: 8 },
    ],
  },
  kpis: { overview: ['lostDeals'] },
};

describe('dashboard filters in the address', () => {
  it('keeps what it knows and drops the rest', () => {
    expect(
      parseSearch({ range: 'last7', teamId, owner: 'nobody', page: 3 }),
    ).toEqual({ range: 'last7', teamId });
    expect(parseSearch({ currency: 'BTC', view: 'secret' })).toEqual({});
  });
  it('uses custom dates only as a complete, valid pair', () => {
    const custom = { range: 'custom', from: '2026-03-01', to: '2026-03-31' };
    expect(parseSearch(custom)).toEqual(custom);
    expect(parseSearch({ ...custom, to: '2026-02-01' })).toEqual({});
    expect(parseSearch({ range: 'custom', from: '2026-03-01' })).toEqual({});
    expect(parseSearch({ from: '2026-03-01' })).toEqual({});
  });
  it('prefers the address over saved defaults', () => {
    expect(resolveQuery({}, null, 'overview')).toEqual({
      range: 'last30',
      compare: 'period',
    });
    expect(resolveQuery({ range: 'today' }, saved, 'overview')).toEqual({
      range: 'today',
      compare: 'year',
    });
  });
  it('limits My work to the member whatever the address says', () => {
    const query = resolveQuery({ owner: 'unassigned', teamId }, null, 'mine');
    expect(filtersOf(query)).toEqual({ owner: 'mine' });
  });
});

describe('dashboard layouts', () => {
  const sales: PermissionKey[] = [
    'organization.read',
    'sales.read',
    'deals.read',
    'pipelines.read',
  ];
  const ids = (held: PermissionKey[]) =>
    layoutFor('overview', null, held).map(({ id }) => id);

  it('leaves out widgets a role cannot read', () => {
    expect(ids(['organization.read'])).toEqual([]);
    expect(ids(sales)).toEqual([
      'kpis',
      'revenue',
      'forecast',
      'attention',
      'pipeline',
      'insights',
    ]);
    expect(layoutFor('overview', saved, ['leads.read'])).toEqual([
      { id: 'funnel', size: 6 },
    ]);
    expect(kpisFor('overview', saved, sales)).toEqual(['lostDeals']);
    expect(kpisFor('overview', null, ['leads.read'])).toEqual([
      'newLeads',
      'leadConversion',
    ]);
  });
  it('opens the saved view only while it is allowed', () => {
    expect(availableViews(sales)).toEqual(['overview', 'mine']);
    expect(currentView(undefined, 'workspace', 'MEMBER', sales)).toBe('mine');
    expect(currentView(undefined, null, 'OWNER', sales)).toBe('overview');
    expect(currentView('team', null, 'MANAGER', sales)).toBe('overview');
    expect(
      currentView(undefined, null, 'MANAGER', [...sales, 'members.read']),
    ).toBe('team');
  });
});
