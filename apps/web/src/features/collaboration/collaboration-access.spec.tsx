import { act, fireEvent, screen } from '@testing-library/react';
import { Outlet } from '@tanstack/react-router';
import { beforeEach, expect, it } from 'vitest';
import { hold, renderAt, startWorkspace } from '../../test/workspace';
import { WorkspaceSwitcher } from '../organizations/workspace-switcher';
import { CollaborationAccess } from './collaboration-access';

const shell = () => (
  <>
    <WorkspaceSwitcher />
    <main id="main">
      <Outlet />
    </main>
  </>
);
const page = () => (
  <CollaborationAccess permission="organization.read">
    {() => <h1 tabIndex={-1}>Page</h1>}
  </CollaborationAccess>
);

beforeEach(startWorkspace);

it('moves focus to the page heading once access is known', async () => {
  renderAt(shell, page);
  expect(await screen.findByRole('heading', { name: 'Page' })).toHaveFocus();
});

it('leaves the workspace menu open when access arrives after it was opened', async () => {
  const release = hold('access');
  renderAt(shell, page);
  fireEvent.keyDown(
    await screen.findByRole('button', { name: 'Switch workspace, Acme' }),
    { key: 'Enter' },
  );
  await screen.findByRole('menuitem', { name: /^Acme/ });
  await act(async () => release());
  await screen.findByText('Page');
  expect(screen.getByRole('menuitem', { name: /^Acme/ })).toBeVisible();
});
