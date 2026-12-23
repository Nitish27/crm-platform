import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Outlet } from '@tanstack/react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { LeadCounts, LeadView, PermissionKey } from '@crm/contracts';
import { leadView } from '../../test/lead-fixtures';
import {
  access,
  answer,
  renderAt,
  requests,
  respond,
  startWorkspace,
} from '../../test/workspace';
import { LeadsPage } from './leads-page';

const uuid = (n: number) => `00000000-0000-4000-8000-0000000006${n}`;
const now = new Date('2026-12-16T15:00:00.000Z');
const dana = leadView({
  id: uuid(10),
  revision: 1,
  status: 'NEW',
  createdAt: '2026-12-16T12:55:00.000Z',
  statusChangedAt: '2026-12-16T12:55:00.000Z',
  owner: { id: access.membershipId, name: 'Alex Morgan' },
});
const sam = leadView({
  id: uuid(11),
  firstName: 'Sam',
  lastName: 'Ortiz',
  email: 'sam@example.test',
  companyName: 'Contoso',
  revision: 4,
  status: 'ATTEMPTING',
  owner: { id: access.membershipId, name: 'Alex Morgan' },
  lastTouch: {
    kind: 'CALL',
    outcome: 'NO_ANSWER',
    direction: 'OUTBOUND',
    occurredAt: '2026-12-15T10:00:00.000Z',
  },
});
const counts: LeadCounts = {
  views: { mine: 2, unassigned: 3, open: 12, closed: 4 },
  queues: { first_touch: 1, over_target: 1, no_next_step: 1, follow_up_due: 2 },
  statuses: { NEW: 1, ATTEMPTING: 1, CONNECTED: 0, QUALIFIED: 0 },
};
const page = (leads: LeadView[]) => ({
  total: leads.length,
  nextCursor: null,
  leads,
  today: '2026-12-16',
  responseTargetMinutes: 60,
});
const shell = () => (
  <main id="main">
    <Outlet />
  </main>
);
const grant = (...permissions: PermissionKey[]) =>
  answer('access', {
    ...access,
    permissions: [...access.permissions, ...permissions],
  });
const listUrls = () =>
  requests
    .filter(({ url, method }) => method === 'GET' && /\/leads\?/.test(url))
    .map(({ url }) => url);
const rowOf = (name: string) =>
  screen.getByRole('button', { name }).closest('tr') as HTMLElement;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now });
  startWorkspace();
  grant('leads.read', 'leads.create', 'leads.update', 'members.read');
  answer('leadCounts', counts);
  answer('leads', page([dana, sam]));
});
afterEach(() => vi.useRealTimers());

it('opens on my open leads with counts', async () => {
  renderAt(shell, LeadsPage);
  expect(
    await screen.findByRole('button', { name: 'Dana Wells' }),
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Sam Ortiz' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'My open leads 2' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(screen.getByRole('link', { name: 'Unassigned 3' })).toBeVisible();
  expect(
    await screen.findByText(
      '1 of your leads waits for a first touch, 1 over the 1 hour target. 2 follow-ups due.',
    ),
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Over target 1' })).toBeVisible();
  expect(listUrls()[0]).toContain('view=mine');
  expect(listUrls()[0]).toContain('sort=attention');
});

it('filters by a chip and keeps it in the address', async () => {
  const router = renderAt(shell, LeadsPage);
  const chip = await screen.findByRole('button', { name: 'Over target 1' });
  fireEvent.click(chip);
  await waitFor(() =>
    expect(router.state.location.search).toMatchObject({
      queue: 'over_target',
    }),
  );
  await waitFor(() =>
    expect(listUrls().some((url) => url.includes('queue=over_target'))).toBe(
      true,
    ),
  );
  expect(screen.getByRole('button', { name: 'Over target 1' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

it('shows over target in words', async () => {
  renderAt(shell, LeadsPage);
  await screen.findByRole('button', { name: 'Dana Wells' });
  // Phones repeat the wait under the name, so read the wait column.
  const wait = (name: string) =>
    within(rowOf(name).querySelector('td[data-size="wait"]') as HTMLElement);
  expect(wait('Dana Wells').getByText('Waiting 2 h 5 min')).toBeVisible();
  expect(wait('Dana Wells').getByText('Over target')).toBeVisible();
  expect(wait('Sam Ortiz').getByText('Call · No answer')).toBeVisible();
  expect(within(rowOf('Sam Ortiz')).getByText('No next step')).toBeVisible();
});

it('moves a card with the Move menu', async () => {
  respond('leads', (_method, url) =>
    Response.json(page(url.includes('status=ATTEMPTING') ? [sam] : [])),
  );
  renderAt(shell, LeadsPage, '/workspace?layout=board');
  const board = await screen.findByRole('region', { name: 'Lead board' });
  const column = await within(board).findByRole('region', {
    name: 'Attempting',
  });
  await within(column).findByRole('button', { name: 'Sam Ortiz' });
  fireEvent.keyDown(
    within(column).getByRole('button', { name: 'Move Sam Ortiz' }),
    { key: 'Enter' },
  );
  expect(
    screen.queryByRole('menuitem', { name: 'Attempting' }),
  ).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Connected' }));
  await waitFor(() =>
    expect(
      requests.find(
        ({ method, url }) => method === 'PATCH' && url.endsWith(sam.id),
      )?.body,
    ).toEqual({ revision: 4, status: 'CONNECTED' }),
  );
});

it('disqualifies the selection in one batch', async () => {
  answer('leadSettings', {
    revision: 1,
    responseTargetMinutes: 60,
    sources: [],
    reasons: [
      {
        id: uuid(20),
        name: 'Not a fit',
        suggestReopenDays: null,
        archived: false,
      },
    ],
  });
  answer('leadStatus', { updated: 2 });
  renderAt(shell, LeadsPage);
  fireEvent.click(
    await screen.findByRole('checkbox', { name: 'Select Dana Wells' }),
  );
  fireEvent.click(screen.getByRole('checkbox', { name: 'Select Sam Ortiz' }));
  const bar = screen.getByRole('region', { name: 'Selected leads' });
  expect(within(bar).getByText('2 selected')).toBeVisible();
  fireEvent.click(within(bar).getByRole('button', { name: 'Disqualify' }));
  const dialog = await screen.findByRole('dialog', {
    name: 'Disqualify 2 leads',
  });
  fireEvent.click(
    await within(dialog).findByRole('radio', { name: 'Not a fit' }),
  );
  fireEvent.click(
    within(dialog).getByRole('button', { name: 'Disqualify 2 leads' }),
  );
  await waitFor(() =>
    expect(
      requests.filter(({ url }) => url.endsWith('/leads/status')),
    ).toHaveLength(1),
  );
  expect(
    requests.find(({ url }) => url.endsWith('/leads/status'))?.body,
  ).toEqual({
    leads: [
      { id: uuid(10), revision: 1 },
      { id: uuid(11), revision: 4 },
    ],
    status: 'DISQUALIFIED',
    disqualification: { reasonId: uuid(20), note: '', reopenOn: null },
  });
});

it("keeps Home's status filter removable", async () => {
  const router = renderAt(
    shell,
    LeadsPage,
    '/workspace?owner=unassigned&status=NEW',
  );
  expect(
    await screen.findByRole('link', { name: 'Unassigned 3' }),
  ).toHaveAttribute('aria-current', 'page');
  await waitFor(() =>
    expect(
      listUrls().some(
        (url) => url.includes('view=unassigned') && url.includes('status=NEW'),
      ),
    ).toBe(true),
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'Remove filter Status: New' }),
  );
  await waitFor(() =>
    expect(router.state.location.search).not.toHaveProperty('status'),
  );
  expect(
    screen.queryByRole('button', { name: 'Remove filter Status: New' }),
  ).not.toBeInTheDocument();
});
