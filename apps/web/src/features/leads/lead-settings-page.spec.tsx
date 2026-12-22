import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Outlet } from '@tanstack/react-router';
import { beforeEach, expect, it } from 'vitest';
import type { LeadSettings, PermissionKey } from '@crm/contracts';
import {
  access,
  answer,
  poll,
  renderAt,
  requests,
  respond,
  startWorkspace,
} from '../../test/workspace';
import { LeadSettingsPage } from './lead-settings-page';

const uuid = (n: number) => `00000000-0000-4000-8000-0000000001${n}`;
const settings: LeadSettings = {
  revision: 4,
  responseTargetMinutes: 60,
  sources: [
    { id: uuid(10), name: 'Website', archived: false },
    { id: uuid(11), name: 'Referral', archived: false },
    { id: uuid(12), name: 'Trade show', archived: true },
  ],
  reasons: [
    {
      id: uuid(20),
      name: 'No response',
      suggestReopenDays: 30,
      archived: false,
    },
  ],
};
const shell = () => (
  <main id="main">
    <Outlet />
  </main>
);
const grant = (...extra: PermissionKey[]) =>
  answer('access', {
    ...access,
    permissions: [...access.permissions, 'leads.read', ...extra],
  });
const saves = () =>
  requests.filter(
    ({ url, method }) => url.endsWith('/lead-settings') && method === 'PUT',
  );

beforeEach(() => {
  startWorkspace();
  answer('leadSettings', settings);
});

it('saves renamed sources with the loaded revision', async () => {
  grant('leads.configure');
  respond('leadSettings', (method) =>
    Response.json(
      method === 'PUT'
        ? {
            ...settings,
            revision: 5,
            sources: [
              { ...settings.sources[0], name: 'Web site' },
              ...settings.sources.slice(1),
            ],
          }
        : settings,
    ),
  );
  renderAt(shell, LeadSettingsPage);
  const name = await screen.findByRole('textbox', { name: 'Source 1 name' });
  expect(name).toHaveValue('Website');
  fireEvent.change(name, { target: { value: 'Web site' } });

  // Someone else saves meanwhile; the draft keeps its own revision.
  answer('leadSettings', { ...settings, revision: 9 });
  await poll();
  expect(screen.getByRole('textbox', { name: 'Source 1 name' })).toHaveValue(
    'Web site',
  );

  fireEvent.click(screen.getByRole('button', { name: 'Save lead settings' }));
  await waitFor(() => expect(saves()).toHaveLength(1));
  expect(saves()[0]?.body).toEqual({
    revision: 4,
    responseTargetMinutes: 60,
    sources: [
      { id: uuid(10), name: 'Web site', archived: false },
      { id: uuid(11), name: 'Referral', archived: false },
      { id: uuid(12), name: 'Trade show', archived: true },
    ],
    reasons: [
      {
        id: uuid(20),
        name: 'No response',
        suggestReopenDays: 30,
        archived: false,
      },
    ],
  });
});

it('shows the lists read-only without the grant', async () => {
  grant();
  renderAt(shell, LeadSettingsPage);
  expect(await screen.findByText('Website')).toBeVisible();
  expect(screen.getByText('No response')).toBeVisible();
  expect(screen.getByText('Read-only lead settings')).toBeVisible();
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Save lead settings' }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole('combobox', { name: 'Response target' }),
  ).toBeDisabled();
});

it('keeps the draft and offers a reload when someone else saved first', async () => {
  grant('leads.configure');
  respond('leadSettings', (method) =>
    method === 'PUT'
      ? Response.json(
          {
            status: 409,
            code: 'LEAD_SETTINGS_CONFLICT',
            detail:
              'Someone changed these settings. Reload to see their version.',
          },
          { status: 409 },
        )
      : Response.json(settings),
  );
  renderAt(shell, LeadSettingsPage);
  const name = await screen.findByRole('textbox', { name: 'Source 2 name' });
  fireEvent.change(name, { target: { value: 'Referrals' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save lead settings' }));
  expect(
    await screen.findByText(
      'Someone changed these settings. Reload to see their version.',
    ),
  ).toBeVisible();
  expect(screen.getByRole('textbox', { name: 'Source 2 name' })).toHaveValue(
    'Referrals',
  );

  answer('leadSettings', {
    ...settings,
    revision: 6,
    sources: [{ id: uuid(10), name: 'Inbound', archived: false }],
  });
  fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
  await waitFor(() =>
    expect(screen.getByRole('textbox', { name: 'Source 1 name' })).toHaveValue(
      'Inbound',
    ),
  );
  expect(
    screen.queryByRole('textbox', { name: 'Source 2 name' }),
  ).not.toBeInTheDocument();
});
