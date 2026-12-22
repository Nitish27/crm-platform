import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Outlet } from '@tanstack/react-router';
import { beforeEach, expect, it } from 'vitest';
import type { LeadSettings } from '@crm/contracts';
import { leadView } from '../../test/lead-fixtures';
import {
  answer,
  context,
  renderAt,
  requests,
  respond,
  startWorkspace,
} from '../../test/workspace';
import { QuickCreate } from '../crm/quick-create';
import { LeadDrawer } from './lead-drawer';

const uuid = (n: number) => `00000000-0000-4000-8000-0000000002${n}`;
const settings: LeadSettings = {
  revision: 1,
  responseTargetMinutes: 60,
  sources: [
    { id: uuid(10), name: 'Website', archived: false },
    { id: uuid(11), name: 'Referral', archived: false },
    { id: uuid(12), name: 'Trade show', archived: true },
  ],
  reasons: [],
};
const shell = () => (
  <main id="main">
    <h1>Leads</h1>
    <Outlet />
  </main>
);
const page = () => <LeadDrawer context={context} close={() => {}} />;
const creates = () =>
  requests.filter(
    ({ url, method }) => url.endsWith('/leads') && method === 'POST',
  );

beforeEach(() => {
  startWorkspace();
  answer('leadSettings', settings);
});

it('opens on First name', async () => {
  renderAt(shell, page);
  const first = await screen.findByRole('textbox', { name: 'First name' });
  await waitFor(() => expect(first).toHaveFocus());
});

it('warns about a lead with the same email', async () => {
  answer('leadMatches', {
    leads: [
      {
        id: uuid(30),
        name: 'Dana Wells',
        status: 'ATTEMPTING',
        owner: { id: uuid(31), name: 'Priya Novak' },
      },
    ],
    contacts: [],
  });
  renderAt(shell, page);
  fireEvent.change(await screen.findByRole('textbox', { name: /^Email/ }), {
    target: { value: 'dana@example.test' },
  });
  const notice = await screen.findByText('Possible duplicate:', undefined, {
    timeout: 2000,
  });
  expect(
    within(notice.parentElement!).getByRole('link', {
      name: 'Dana Wells · Attempting · Priya Novak',
    }),
  ).toBeVisible();
  expect(
    requests.some(({ url }) =>
      url.includes('/leads/matches?email=dana%40example.test'),
    ),
  ).toBe(true);
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
});

it('keeps the source after Save and add another', async () => {
  respond('leads', (method) =>
    method === 'POST'
      ? Response.json({ lead: leadView({ source: 'Referral' }) })
      : Response.json({}),
  );
  renderAt(shell, page);
  const first = await screen.findByRole('textbox', { name: 'First name' });
  fireEvent.change(first, { target: { value: 'Dana' } });
  const source = screen.getByRole('combobox', { name: /^Source/ });
  await waitFor(() =>
    expect(
      within(source).getByRole('option', { name: 'Referral' }),
    ).toBeInTheDocument(),
  );
  expect(
    within(source).queryByRole('option', { name: 'Trade show' }),
  ).not.toBeInTheDocument();
  fireEvent.change(source, { target: { value: 'Referral' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save and add another' }));

  await waitFor(() => expect(creates()).toHaveLength(1));
  expect(creates()[0]?.body).toMatchObject({
    firstName: 'Dana',
    source: 'Referral',
    status: 'NEW',
  });
  await waitFor(() =>
    expect(screen.getByRole('textbox', { name: 'First name' })).toHaveValue(''),
  );
  expect(screen.getByRole('combobox', { name: /^Source/ })).toHaveValue(
    'Referral',
  );
  expect(screen.getByRole('textbox', { name: 'First name' })).toHaveFocus();
});

it('opens from Quick create with the typed name', async () => {
  renderAt(shell, () => (
    <QuickCreate
      context={context}
      draft={{ kind: 'lead', name: 'Dana Maria Wells' }}
      close={() => {}}
    />
  ));
  expect(await screen.findByRole('dialog', { name: 'Add lead' })).toBeVisible();
  expect(screen.getByRole('textbox', { name: 'First name' })).toHaveValue(
    'Dana Maria',
  );
  expect(screen.getByRole('textbox', { name: /^Last name/ })).toHaveValue(
    'Wells',
  );
});
