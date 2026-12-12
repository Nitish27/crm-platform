import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Outlet } from '@tanstack/react-router';
import { beforeEach, expect, it } from 'vitest';
import {
  fail,
  poll,
  renderAt,
  restore,
  startWorkspace,
} from '../../test/workspace';
import { HomePage } from './home-page';

const shell = () => (
  <main id="main">
    <Outlet />
  </main>
);

beforeEach(startWorkspace);

/** One line from each section that loads separately. */
const loaded = [/^Next setup step/, '$900', 'Call notes'];

async function editDealValue() {
  renderAt(shell, HomePage);
  fireEvent.click(
    await screen.findByRole('button', { name: 'Set value, Renewal' }),
  );
  fireEvent.change(await screen.findByLabelText(/^Deal value/), {
    target: { value: '4200' },
  });
}

it.each([
  'directory',
  'organization',
  'home',
  'today',
  'sales',
  'activities',
] as const)(
  'keeps the page and an open deal edit when a background %s refresh fails',
  async (endpoint) => {
    await editDealValue();
    for (const content of loaded) await screen.findByText(content);
    fail(endpoint, 503);
    await poll();
    expect(screen.getByLabelText(/^Deal value/)).toHaveValue('4200');
    for (const content of loaded)
      expect(screen.getByText(content)).toBeVisible();
    restore(endpoint);
    await poll();
    expect(screen.getByLabelText(/^Deal value/)).toHaveValue('4200');
  },
);

it('hides workspace data and offers a retry when the access check fails', async () => {
  renderAt(shell, HomePage);
  await screen.findByRole('link', { name: 'Renewal' });
  fail('access', 503);
  await poll();
  expect(screen.queryByRole('link', { name: 'Renewal' })).toBeNull();
  restore('access');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('link', { name: 'Renewal' })).toBeVisible();
});

it('says the page may be out of date while today’s work cannot be refreshed', async () => {
  renderAt(shell, HomePage);
  await screen.findByRole('link', { name: 'Renewal' });
  fail('today', 503);
  await poll();
  expect(
    await screen.findByText('Today’s work could not be refreshed'),
  ).toBeVisible();
  expect(screen.getByRole('link', { name: 'Renewal' })).toBeVisible();
  restore('today');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() =>
    expect(
      screen.queryByText('Today’s work could not be refreshed'),
    ).toBeNull(),
  );
});

it('reports a first load that fails instead of showing an empty day', async () => {
  fail('today', 503);
  renderAt(shell, HomePage);
  expect(
    await screen.findByText('Today’s work could not be loaded'),
  ).toBeVisible();
  expect(screen.queryByText('Deals that need attention')).toBeNull();
});

it.each(['directory', 'organization', 'access', 'today'] as const)(
  'hides workspace data when %s is refused',
  async (endpoint) => {
    renderAt(shell, HomePage);
    await screen.findByRole('link', { name: 'Renewal' });
    fail(endpoint, 403);
    await poll();
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Renewal' })).toBeNull(),
    );
  },
);
