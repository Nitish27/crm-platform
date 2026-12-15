import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import {
  fail,
  poll,
  renderAt,
  restore,
  startWorkspace,
} from '../../test/workspace';
import { useShellStore } from '../stores/shell-store';
import { AppShell } from './app-shell';

beforeEach(() => {
  startWorkspace();
  useShellStore.setState({ creating: null, commandOpen: false });
});

async function typeNewContact() {
  renderAt(AppShell, () => <h1 tabIndex={-1}>Page</h1>);
  fireEvent.keyDown(await screen.findByRole('button', { name: 'New' }), {
    key: 'Enter',
  });
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Contact' }));
  fireEvent.change(await screen.findByLabelText('First name'), {
    target: { value: 'Dana' },
  });
}

it.each(['session', 'directory', 'access'] as const)(
  'keeps a new record being typed when the background %s check fails',
  async (endpoint) => {
    await typeNewContact();
    fail(endpoint, 503);
    await poll();
    expect(screen.getByLabelText('First name')).toHaveValue('Dana');
    restore(endpoint);
    await poll();
    expect(screen.getByLabelText('First name')).toHaveValue('Dana');
  },
);

it('hides navigation that depends on access while the check fails', async () => {
  renderAt(AppShell, () => <h1 tabIndex={-1}>Page</h1>);
  await screen.findByRole('link', { name: 'Contacts' });
  fail('access', 503);
  await poll();
  expect(screen.queryByRole('link', { name: 'Contacts' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'New' })).toBeNull();
});

it.each([403, 404])(
  'discards a new record when access is refused with %i',
  async (status) => {
    await typeNewContact();
    fail('access', status);
    await poll();
    await waitFor(() =>
      expect(screen.queryByLabelText('First name')).toBeNull(),
    );
    expect(screen.queryByRole('button', { name: 'New' })).toBeNull();
    // Regained access must not bring the abandoned form back.
    restore('access');
    await poll();
    await screen.findByRole('button', { name: 'New' });
    expect(screen.queryByLabelText('First name')).toBeNull();
  },
);
