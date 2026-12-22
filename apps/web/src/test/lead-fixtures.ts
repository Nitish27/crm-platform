import type { LeadView } from '@crm/contracts';

const at = '2026-12-14T09:00:00.000Z';

/** A lead as the API returns it; override what a test cares about. */
export const leadView = (overrides: Partial<LeadView> = {}): LeadView => ({
  id: '00000000-0000-4000-8000-000000000301',
  firstName: 'Dana',
  lastName: 'Wells',
  email: 'dana@example.test',
  phone: '',
  title: '',
  companyName: 'Northwind',
  source: 'Website',
  status: 'NEW',
  owner: null,
  revision: 0,
  createdAt: at,
  updatedAt: at,
  score: null,
  convertedAt: null,
  convertedContact: null,
  convertedCompany: null,
  statusChangedAt: at,
  firstTouchAt: null,
  reopenCount: 0,
  disqualification: null,
  lastTouch: null,
  nextTask: null,
  ...overrides,
});
