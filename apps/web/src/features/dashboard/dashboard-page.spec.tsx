import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Outlet } from '@tanstack/react-router';
import { beforeEach, expect, it } from 'vitest';
import type { PermissionKey } from '@crm/contracts';
import {
  access,
  answer,
  dashboard,
  fail,
  hold,
  poll,
  renderAt,
  requests,
  restore,
  startWorkspace,
} from '../../test/workspace';
import { DashboardPage } from './dashboard-page';

const shell = () => (
  <main id="main">
    <Outlet />
  </main>
);
const open = (path?: string) => renderAt(shell, DashboardPage, path);
const region = (name: string) => screen.findByRole('region', { name });
const asked = (endpoint: string) =>
  requests
    .map(({ url }) => url)
    .filter((url) => url.includes(`/dashboard/${endpoint}`));

beforeEach(startWorkspace);

/** One line from each part that loads separately. */
const loaded = [
  /^Next setup step/,
  '$900 from 1 deal.',
  /^\$900 short of target/,
  'Average age',
  'You have no tasks due today or earlier.',
];

async function editDealValue() {
  open();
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
  'options',
  'preferences',
  'summary',
  'pipeline',
  'forecast',
  'attention',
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
  open();
  await screen.findByRole('link', { name: 'Renewal' });
  fail('access', 503);
  await poll();
  expect(screen.queryByRole('link', { name: 'Renewal' })).toBeNull();
  restore('access');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('link', { name: 'Renewal' })).toBeVisible();
});

it.each(['directory', 'organization', 'access', 'attention'] as const)(
  'hides deals and their open form when %s is refused',
  async (endpoint) => {
    await editDealValue();
    fail(endpoint, 403);
    await poll();
    await waitFor(() => {
      expect(screen.queryByText('Renewal')).toBeNull();
      expect(screen.queryByLabelText(/^Deal value/)).toBeNull();
    });
  },
);

it('reports one failed widget in its own place and recovers it alone', async () => {
  fail('forecast', 503);
  open();
  const forecast = await region('Forecast');
  expect(await within(forecast).findByRole('alert')).toBeVisible();
  expect(await screen.findByText('$900 from 1 deal.')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Renewal' })).toBeVisible();
  restore('forecast');
  const before = asked('summary').length;
  fireEvent.click(within(forecast).getByRole('button', { name: 'Try again' }));
  expect(await within(forecast).findByText('Won so far')).toBeVisible();
  expect(asked('summary')).toHaveLength(before);
});

it('says when the numbers on screen are older than the failed refresh', async () => {
  open();
  const forecast = await region('Forecast');
  await within(forecast).findByText('Won so far');
  fail('forecast', 503);
  await poll();
  expect(await within(forecast).findByRole('alert')).toHaveTextContent(
    'last loaded numbers',
  );
  expect(within(forecast).getByText('Won so far')).toBeVisible();
});

it('asks for shared numbers once', async () => {
  open();
  await screen.findByText('$900 from 1 deal.');
  await screen.findByRole('link', { name: 'Renewal' });
  for (const endpoint of ['summary', 'pipeline', 'attention', 'options'])
    expect(asked(endpoint)).toHaveLength(1);
});

it('leaves out what the role cannot read instead of showing zero', async () => {
  const permissions: PermissionKey[] = ['organization.read', 'activities.read'];
  answer('access', { ...access, permissions });
  answer('summary', { ...dashboard.summary, deals: null, currency: null });
  answer('options', { ...dashboard.options, hasDeals: null });
  answer('preferences', {
    revision: 1,
    settings: {
      view: null,
      range: null,
      compare: null,
      layouts: {
        overview: [
          { id: 'kpis', size: 12 },
          { id: 'revenue', size: 8 },
        ],
      },
      kpis: { overview: ['won', 'tasksCompleted'] },
    },
  });
  open();
  expect(await screen.findByText('Tasks completed')).toBeVisible();
  expect(screen.queryByText('Won value')).toBeNull();
  expect(screen.queryByText(/\$0/)).toBeNull();
  expect(screen.queryByRole('region', { name: 'Won deals' })).toBeNull();
  // A saved layout never makes the browser ask for refused data.
  expect(asked('pipeline')).toEqual([]);
  expect(asked('team')).toEqual([]);
});

it('opens the records behind a number and returns to it', async () => {
  open('/workspace?range=last90');
  const value = await screen.findByRole('button', {
    name: '$900. Open the records',
  });
  value.focus();
  fireEvent.click(value);
  const drawer = await screen.findByRole('dialog', { name: 'Won deals' });
  expect(
    await within(drawer).findByRole('link', { name: 'Signed contract' }),
  ).toBeVisible();
  const [records] = asked('records');
  expect(records).toContain('range=last90');
  expect(records).toContain('set=won');
  fireEvent.keyDown(drawer, { key: 'Escape' });
  await waitFor(() => expect(value).toHaveFocus());
});

it('dates the records by the workspace day that counted them', async () => {
  const [record] =
    dashboard.records.kind === 'deals' ? dashboard.records.deals : [];
  answer('options', { ...dashboard.options, timeZone: 'Asia/Kolkata' });
  answer('records', {
    ...dashboard.records,
    deals: [{ ...record, closedAt: '2026-12-12T19:00:00.000Z' }],
  });
  open();
  fireEvent.click(
    await screen.findByRole('button', { name: '$900. Open the records' }),
  );
  expect(await screen.findByText('Closed Dec 13, 2026')).toBeVisible();
});

it('removes the listed records when access to them is refused', async () => {
  open();
  fireEvent.click(
    await screen.findByRole('button', { name: '$900. Open the records' }),
  );
  const contract = { name: 'Signed contract' };
  expect(await screen.findByRole('link', contract)).toBeVisible();
  fail('records', 503);
  await poll();
  expect(screen.getByRole('link', contract)).toBeVisible();
  fail('records', 403);
  await poll();
  expect(screen.queryByRole('link', contract)).toBeNull();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
});

it('loads key numbers as a list inside its status', async () => {
  const release = hold('summary');
  open();
  const loading = await screen.findByRole('status', {
    name: 'Loading key numbers',
  });
  expect(within(loading).getByRole('list')).toBeInTheDocument();
  release();
  expect(await screen.findByText('$900 from 1 deal.')).toBeVisible();
});

it('keeps the period and filters in the address', async () => {
  const router = open('/workspace?range=this_quarter&owner=mine&bad=1');
  await screen.findByText('$900 from 1 deal.');
  expect(asked('summary')[0]).toContain('range=this_quarter');
  expect(asked('summary')[0]).toContain('owner=mine');
  fireEvent.click(
    screen.getByRole('button', { name: /^Period:\s*This quarter/ }),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Last 7 days' }));
  await waitFor(() => expect(asked('summary').at(-1)).toContain('range=last7'));
  expect(router.state.location.search).toEqual({
    range: 'last7',
    owner: 'mine',
  });
  fireEvent.click(screen.getByRole('button', { name: 'Remove owner filter' }));
  await waitFor(() =>
    expect(router.state.location.search).toEqual({ range: 'last7' }),
  );
});

it('explains an impossible custom range and asks for nothing', async () => {
  open();
  await screen.findByText('$900 from 1 deal.');
  fireEvent.click(screen.getByRole('button', { name: /^Period:/ }));
  fireEvent.change(await screen.findByLabelText('From'), {
    target: { value: '2026-12-10' },
  });
  fireEvent.change(screen.getByLabelText('To'), {
    target: { value: '2026-12-01' },
  });
  const before = requests.length;
  fireEvent.click(screen.getByRole('button', { name: 'Use these dates' }));
  expect(
    await screen.findByText('End on or after the start date.'),
  ).toBeVisible();
  expect(requests).toHaveLength(before);
});

it('saves a changed layout with the revision it started from', async () => {
  answer('preferences', { settings: null, revision: 4 });
  open();
  await screen.findByText('$900 from 1 deal.');
  fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
  const sheet = await screen.findByRole('dialog', {
    name: 'Customize sales overview',
  });
  fireEvent.click(within(sheet).getByRole('switch', { name: 'Show Forecast' }));
  const down = within(sheet).getByRole('button', {
    name: 'Move Won deals down',
  });
  fireEvent.click(down);
  expect(
    within(sheet).getByText(/^Won deals is now 3 of \d+\.$/),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(
      within(sheet).getByRole('button', { name: 'Move Won deals down' }),
    ).toHaveFocus(),
  );
  // A refresh in between must not swap the revision under the draft.
  answer('preferences', { settings: null, revision: 5 });
  await poll();
  const saved = {
    settings: {
      view: null,
      range: null,
      compare: null,
      layouts: {
        overview: [
          { id: 'kpis', size: 12 },
          { id: 'attention', size: 8 },
        ],
      },
      kpis: {},
    },
    revision: 6,
  };
  answer('preferences', saved);
  fireEvent.click(within(sheet).getByRole('button', { name: 'Save changes' }));
  await waitFor(() =>
    expect(requests.some(({ method }) => method === 'PUT')).toBe(true),
  );
  const put = requests.find(({ method }) => method === 'PUT')!;
  expect(put.body).toMatchObject({
    revision: 4,
    settings: {
      layouts: {
        overview: [
          { id: 'kpis', size: 12 },
          { id: 'attention', size: 8 },
          { id: 'revenue', size: 8 },
          { id: 'priorities', size: 4 },
          { id: 'pipeline', size: 6 },
          { id: 'insights', size: 4 },
        ],
      },
      // Key numbers were not touched, so they keep following the default.
      kpis: {},
    },
  });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.queryByRole('region', { name: 'Forecast' })).toBeNull();
});

it('keeps the draft when the layout changed somewhere else', async () => {
  open();
  await screen.findByText('$900 from 1 deal.');
  fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
  const sheet = await screen.findByRole('dialog');
  const forecast = within(sheet).getByRole('switch', { name: 'Show Forecast' });
  fireEvent.click(forecast);
  fail('preferences', 409, 'PUT');
  fireEvent.click(within(sheet).getByRole('button', { name: 'Save changes' }));
  expect(await within(sheet).findByRole('alert')).toBeVisible();
  expect(
    within(sheet).getByRole('switch', { name: 'Show Forecast' }),
  ).not.toBeChecked();
});

it('uses the usual layout when the saved one cannot be loaded', async () => {
  fail('preferences', 503);
  open();
  expect(
    await screen.findByText('Your saved layout could not be loaded'),
  ).toBeVisible();
  expect(await screen.findByText('$900 from 1 deal.')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Customize' })).toBeDisabled();
});

it('starts a workspace without records with first steps, not zeros', async () => {
  answer('options', {
    ...dashboard.options,
    currency: null,
    currencies: [],
    hasDeals: false,
  });
  open();
  expect(
    await screen.findByRole('region', {
      name: 'Your numbers start with your first records',
    }),
  ).toBeVisible();
  expect(screen.queryByRole('region', { name: 'Forecast' })).toBeNull();
  expect(await region('My priorities')).toBeVisible();
});
