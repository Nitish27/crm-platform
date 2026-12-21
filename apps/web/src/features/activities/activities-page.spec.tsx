import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Outlet } from '@tanstack/react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ActivityView, PermissionKey } from '@crm/contracts';
import {
  access,
  answer,
  context,
  note,
  renderAt,
  requests,
  respond,
  startWorkspace,
} from '../../test/workspace';
import { ActivitiesPage } from './activities-page';
import { RecordTimeline } from './record-timeline';

const uuid = (n: number) => `00000000-0000-4000-8000-0000000000${n}`;
const company = { kind: 'company' as const, id: uuid(20) };
const deal = {
  kind: 'deal' as const,
  id: uuid(21),
  name: 'Solar fleet rollout',
  deal: { amount: '48000.00', currency: 'USD' as const, stage: 'Proposal' },
};
const call: ActivityView = {
  ...note,
  id: note.id,
  kind: 'CALL',
  title: 'Pricing walkthrough',
  body: 'Budget approved.\nSend pricing by Friday.',
  author: { membershipId: uuid(30), name: 'Maya Chen' },
  record: deal,
  occurredAt: '2026-12-16T14:15:00.000Z',
  createdAt: '2026-12-16T14:42:00.000Z',
  outcome: 'CONNECTED',
  direction: 'OUTBOUND',
  durationMinutes: 12,
};
const recap: ActivityView = {
  ...note,
  id: uuid(11),
  title: 'Discovery recap',
  body: 'Two decision makers.',
  author: { membershipId: access.membershipId, name: 'Alex Morgan' },
  occurredAt: '2026-12-15T10:00:00.000Z',
  createdAt: '2026-12-15T10:00:00.000Z',
};
const list = (...activities: ActivityView[]) => ({
  total: activities.length,
  nextCursor: null,
  activities,
});
const shell = () => (
  <main id="main">
    <Outlet />
  </main>
);
const feedUrls = () =>
  requests
    .map(({ url }) => url)
    .filter(
      (url) => /\/activities\?/.test(url) && !url.includes('q=&limit=20'),
    );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T15:00:00Z') });
  startWorkspace();
});
afterEach(() => vi.useRealTimers());

it('groups entries by day and opens in compact rows', async () => {
  answer('feed', list(call, recap));
  renderAt(shell, ActivitiesPage);
  expect(await screen.findByRole('heading', { name: 'Today' })).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Yesterday' })).toBeVisible();
  expect(screen.getByRole('radio', { name: 'Compact' })).toBeChecked();
  expect(screen.getByText('Budget approved.')).toBeVisible();
  expect(screen.queryByText(/logged a call/)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('radio', { name: 'Detailed' }));
  expect(await screen.findByText(/logged a call/)).toBeVisible();
  expect(screen.getByText(/Send pricing by Friday/)).toBeVisible();
  expect(screen.getByText(/logged 2:42/)).toBeVisible();
  expect(screen.getByText('You')).toBeVisible();
  expect(screen.getByText('Maya Chen')).toBeVisible();
});

it('counts each type, caps large counts and leaves type out of the counts', async () => {
  answer('counts', {
    counts: {
      ALL: 1001,
      CALL: 1001,
      MEETING: 0,
      NOTE: 0,
      TASK: 0,
      FILE: 0,
      TAG: 0,
    },
  });
  renderAt(shell, ActivitiesPage);
  const calls = await screen.findByRole('button', { name: /Calls 1,000\+/ });
  fireEvent.click(calls);
  await waitFor(() =>
    expect(feedUrls().some((url) => url.includes('kind=CALL'))).toBe(true),
  );
  expect(calls).toHaveAttribute('aria-pressed', 'true');
  const counted = requests.filter(({ url }) =>
    url.includes('/activities/counts'),
  );
  expect(counted.length).toBeGreaterThan(0);
  expect(counted.every(({ url }) => !url.includes('kind='))).toBe(true);
});

it('opens an entry in a panel named after its title', async () => {
  answer('feed', list(call));
  answer('entry', { activity: call });
  renderAt(shell, ActivitiesPage);
  fireEvent.click(
    await screen.findByRole('button', { name: 'Pricing walkthrough' }),
  );
  const panel = await screen.findByRole('dialog', {
    name: 'Pricing walkthrough',
  });
  expect(within(panel).getByText('Connected')).toBeVisible();
  expect(within(panel).getByText('Outbound')).toBeVisible();
  expect(within(panel).getByText('12 min')).toBeVisible();
  expect(within(panel).getByRole('link', { name: 'Open deal' })).toBeVisible();
});

const writer = {
  ...context,
  access: {
    ...access,
    permissions: [
      ...access.permissions,
      'activities.write',
    ] satisfies PermissionKey[],
  },
};
const timeline = () => (
  <RecordTimeline
    context={writer}
    record={company}
    name="Helios Renewables"
    revision={0}
  />
);

it('starts the log drawer in its first field', async () => {
  respond('feed', () => Response.json(list()));
  renderAt(shell, timeline);
  fireEvent.click(await screen.findByRole('button', { name: 'Add note' }));
  const note = await screen.findByRole('dialog', { name: 'Log activity' });
  await waitFor(() =>
    expect(within(note).getByLabelText('Title')).toHaveFocus(),
  );
  fireEvent.click(within(note).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(note).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'Log call' }));
  const call = await screen.findByRole('dialog', { name: 'Log activity' });
  await waitFor(() =>
    expect(
      within(call).getByRole('radio', { name: 'Connected' }),
    ).toHaveFocus(),
  );
});

it('logs a call with its outcome, direction, time and follow-up', async () => {
  respond('feed', (method) =>
    method === 'POST'
      ? Response.json({ activity: call }, { status: 201 })
      : Response.json(list()),
  );
  renderAt(shell, timeline);
  fireEvent.click(await screen.findByRole('button', { name: 'Log call' }));
  const drawer = await screen.findByRole('dialog', { name: 'Log activity' });
  expect(within(drawer).getByText('Company: Helios Renewables')).toBeVisible();
  fireEvent.click(within(drawer).getByRole('radio', { name: 'No answer' }));
  fireEvent.click(within(drawer).getByRole('radio', { name: 'Inbound' }));
  fireEvent.click(within(drawer).getByRole('button', { name: '15 min ago' }));
  fireEvent.change(within(drawer).getByLabelText(/^Minutes/), {
    target: { value: '5' },
  });
  fireEvent.change(within(drawer).getByLabelText('Summary'), {
    target: { value: 'First call' },
  });
  fireEvent.click(
    within(drawer).getByRole('checkbox', { name: 'Add a follow-up task' }),
  );
  fireEvent.change(await within(drawer).findByLabelText('Task'), {
    target: { value: 'Send pricing' },
  });
  fireEvent.click(within(drawer).getByRole('button', { name: 'Next week' }));
  fireEvent.click(within(drawer).getByRole('button', { name: 'Log call' }));

  await waitFor(() =>
    expect(requests.find(({ method }) => method === 'POST')?.body).toEqual({
      kind: 'CALL',
      record: company,
      title: 'First call',
      body: '',
      occurredAt: '2026-12-16T14:45:00.000Z',
      outcome: 'NO_ANSWER',
      direction: 'INBOUND',
      durationMinutes: 5,
      followUp: { title: 'Send pricing', dueDate: '2026-12-23' },
    }),
  );
});

it('shows a company’s deal activity and can leave it out', async () => {
  answer('feed', list(call));
  renderAt(shell, timeline);
  expect(await screen.findByText(/on Solar fleet rollout/)).toBeVisible();
  expect(feedUrls().some((url) => url.includes('related=true'))).toBe(true);
  const before = feedUrls().length;
  fireEvent.click(
    screen.getByRole('switch', { name: 'Include its contacts and deals' }),
  );
  await waitFor(() => expect(feedUrls().length).toBeGreaterThan(before));
  expect(feedUrls().at(-1)).not.toContain('related=true');
});
