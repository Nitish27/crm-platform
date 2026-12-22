import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Outlet } from '@tanstack/react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AccountSettings, LeadSettings, LeadView } from '@crm/contracts';
import { queryClient } from '../../app/query-client';
import { leadView } from '../../test/lead-fixtures';
import {
  answer,
  context,
  renderAt,
  requests,
  startWorkspace,
  userId,
} from '../../test/workspace';
import { accountSettingsOptions } from '../settings/queries';
import { DisqualifyDialog } from './disqualify-dialog';

const uuid = (n: number) => `00000000-0000-4000-8000-0000000004${n}`;
const settings: LeadSettings = {
  revision: 1,
  responseTargetMinutes: 60,
  sources: [],
  reasons: [
    {
      id: uuid(10),
      name: 'Not a fit',
      suggestReopenDays: null,
      archived: false,
    },
    {
      id: uuid(11),
      name: 'Bad timing',
      suggestReopenDays: 90,
      archived: false,
    },
    {
      id: uuid(12),
      name: 'Old reason',
      suggestReopenDays: null,
      archived: true,
    },
  ],
};
const shell = () => (
  <main id="main">
    <h1>Leads</h1>
    <Outlet />
  </main>
);
const open = (leads: LeadView[]) =>
  renderAt(shell, () => (
    <DisqualifyDialog
      context={context}
      leads={leads}
      close={() => {}}
      returnFocus="lead-actions"
    />
  ));
const dana = leadView({
  id: uuid(20),
  revision: 3,
  status: 'ATTEMPTING',
  owner: { id: uuid(30), name: 'Priya Novak' },
});
const sam = leadView({
  id: uuid(21),
  firstName: 'Sam',
  lastName: 'Ortiz',
  revision: 7,
  status: 'NEW',
});
const writes = () =>
  requests.filter(({ method }) => method === 'POST' || method === 'PATCH');

beforeEach(() => {
  // Late evening in UTC is already the next morning in Auckland.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T23:30:00Z') });
  startWorkspace();
  answer('leadSettings', settings);
  queryClient.setQueryData<AccountSettings>(
    accountSettingsOptions(userId).queryKey,
    {
      profile: {
        name: 'Alex Morgan',
        email: 'alex@example.test',
        emailVerified: true,
        createdAt: '2026-12-01T00:00:00.000Z',
        revision: 0,
      },
      preferences: {
        theme: 'system',
        sidebarCollapsed: false,
        locale: 'en',
        timeZone: 'Pacific/Auckland',
        teamNotifications: true,
        revision: 0,
        reviewedAt: '2026-12-01T00:00:00.000Z',
        appearanceSavedAt: null,
      },
    },
  );
});
afterEach(() => vi.useRealTimers());

it('requires a reason', async () => {
  open([dana]);
  expect(
    await screen.findByRole('dialog', { name: 'Disqualify Dana Wells' }),
  ).toBeVisible();
  expect(await screen.findByRole('radio', { name: 'Not a fit' })).toBeVisible();
  expect(
    screen.queryByRole('radio', { name: 'Old reason' }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Disqualify' }));
  expect(await screen.findByText('Choose a reason.')).toBeVisible();
  expect(writes()).toHaveLength(0);
});

it("fills the reopen date from the reason's suggestion", async () => {
  open([dana]);
  fireEvent.click(await screen.findByRole('radio', { name: 'Bad timing' }));
  // Auckland's today is 2026-12-17; ninety days on is 2027-03-17.
  expect(screen.getByLabelText(/^Reopen on/)).toHaveValue('2027-03-17');
  expect(
    screen.getByText(
      'On that day the lead returns to New, stays with Priya Novak, and gets a task to reconnect.',
    ),
  ).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: "Don't reopen" }));
  expect(screen.getByLabelText(/^Reopen on/)).toHaveValue('');

  fireEvent.click(screen.getByRole('button', { name: 'Disqualify' }));
  await waitFor(() => expect(writes()).toHaveLength(1));
  expect(writes()[0]).toMatchObject({
    method: 'PATCH',
    body: {
      revision: 3,
      status: 'DISQUALIFIED',
      disqualification: { reasonId: uuid(11), note: '', reopenOn: null },
    },
  });
});

it('sends one batch for several leads', async () => {
  answer('leadStatus', { updated: 2 });
  open([dana, sam]);
  expect(
    await screen.findByRole('dialog', { name: 'Disqualify 2 leads' }),
  ).toBeVisible();
  fireEvent.click(await screen.findByRole('radio', { name: 'Not a fit' }));
  fireEvent.click(screen.getByRole('button', { name: 'In 30 days' }));
  fireEvent.click(screen.getByRole('button', { name: 'Disqualify 2 leads' }));
  await waitFor(() => expect(writes()).toHaveLength(1));
  expect(writes()[0]).toMatchObject({
    method: 'POST',
    url: expect.stringMatching(/\/leads\/status$/),
    body: {
      leads: [
        { id: uuid(20), revision: 3 },
        { id: uuid(21), revision: 7 },
      ],
      status: 'DISQUALIFIED',
      disqualification: {
        reasonId: uuid(10),
        note: '',
        reopenOn: '2027-01-16',
      },
    },
  });
});
