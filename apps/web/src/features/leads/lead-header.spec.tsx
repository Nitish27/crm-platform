import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useQuery } from '@tanstack/react-query';
import { Outlet } from '@tanstack/react-router';
import { beforeEach, expect, it } from 'vitest';
import type { LeadView, PermissionKey } from '@crm/contracts';
import { queryClient } from '../../app/query-client';
import { leadView } from '../../test/lead-fixtures';
import {
  answer,
  context,
  endpoints,
  renderAt,
  requests,
  startWorkspace,
} from '../../test/workspace';
import { leadOptions } from '../crm/queries';
import { LeadHeader } from './lead-header';

const uuid = (n: number) => `00000000-0000-4000-8000-0000000007${n}`;
const member = {
  ...context,
  access: {
    ...context.access,
    permissions: [
      ...context.access.permissions,
      'leads.read',
      'leads.update',
      'members.read',
      'activities.write',
    ] satisfies PermissionKey[],
  },
};
const shell = () => (
  <main id="main">
    <Outlet />
  </main>
);
const show = (lead: LeadView) =>
  renderAt(shell, () => <LeadHeader context={member} lead={lead} />);

beforeEach(() => startWorkspace());

it('shows guidance for the current status', async () => {
  show(leadView({ status: 'ATTEMPTING' }));

  const guidance = await screen.findByRole('region', {
    name: 'At Attempting: keep trying, a few different ways',
  });
  expect(
    within(guidance)
      .getAllByRole('listitem')
      .map((item) => item.textContent),
  ).toEqual([
    'Try another channel or time of day.',
    'Leave a short message that says why you are calling.',
    'Set a task for the next attempt.',
  ]);
  expect(screen.queryByText(/^At New:/)).toBeNull();
});

it('offers Reopen now on a disqualified lead', async () => {
  const lead = leadView({
    status: 'DISQUALIFIED',
    revision: 5,
    disqualification: {
      reason: { id: uuid(10), name: 'Bad timing' },
      note: 'Budget opens in spring.',
      reopenOn: '2027-03-17',
    },
  });
  answer('lead', {
    lead: { ...lead, status: 'NEW', revision: 6, disqualification: null },
  });
  show(lead);

  const banner = await screen.findByRole('region', {
    name: 'Disqualified: Bad timing',
  });
  expect(within(banner).getByText('Budget opens in spring.')).toBeVisible();
  expect(within(banner).getByText('Reopens Mar 17, 2027')).toBeVisible();
  // Guidance is for open leads only.
  expect(screen.queryByRole('region', { name: /^At / })).toBeNull();

  fireEvent.click(within(banner).getByRole('button', { name: 'Reopen now' }));
  await waitFor(() =>
    expect(requests.filter(({ method }) => method === 'PATCH')).toEqual([
      {
        url: endpoints.lead,
        method: 'PATCH',
        body: { revision: 5, status: 'NEW' },
      },
    ]),
  );
});

it('marks the current step for assistive technology', async () => {
  show(leadView({ status: 'CONNECTED' }));

  const path = await screen.findByRole('list', { name: 'Lead stage' });
  const steps = within(path).getAllByRole('listitem');
  expect(steps.map((step) => step.textContent)).toEqual([
    'New, done',
    'Attempting, done',
    'Connected',
    'Qualified',
    'Converted',
  ]);
  expect(
    steps.filter((step) => step.getAttribute('aria-current') === 'step'),
  ).toEqual([steps[2]]);
});

it('states the facts it knows and leaves the rest out', async () => {
  show(
    leadView({
      status: 'ATTEMPTING',
      owner: { id: uuid(20), name: 'Priya Novak' },
      firstTouchAt: '2026-12-14T09:06:00.000Z',
      score: { value: 72 } as LeadView['score'],
    }),
  );
  expect(
    await screen.findByText(
      'Owner Priya Novak · Added Dec 14, 2026 · First response 6 min · Source Website · Score 72',
    ),
  ).toBeVisible();
});

it('says why a lead without a reason was disqualified', async () => {
  show(
    leadView({
      status: 'DISQUALIFIED',
      source: '',
      disqualification: { reason: null, note: '', reopenOn: null },
    }),
  );
  expect(
    await screen.findByRole('region', {
      name: 'Disqualified: No reason recorded',
    }),
  ).toBeVisible();
  expect(screen.getByText('Unassigned · Added Dec 14, 2026')).toBeVisible();
  expect(screen.queryByText(/^Reopens/)).toBeNull();
});

/** The header as the lead page shows it, fed by the lead query. */
function LeadPage() {
  const lead = useQuery(leadOptions(member, leadView().id)).data?.lead;
  return lead ? <LeadHeader context={member} lead={lead} /> : null;
}

it('keeps focus on the page when a move removes the focused button', async () => {
  const lead = leadView({
    status: 'DISQUALIFIED',
    revision: 5,
    disqualification: { reason: null, note: '', reopenOn: null },
  });
  answer('lead', { lead });
  renderAt(shell, LeadPage);
  const reopen = await screen.findByRole('button', { name: 'Reopen now' });
  reopen.focus();
  // The refreshed lead is New, so the banner and its button go away.
  act(() =>
    queryClient.setQueryData(leadOptions(member, lead.id).queryKey, {
      lead: { ...lead, status: 'NEW', revision: 6, disqualification: null },
    }),
  );
  await waitFor(() =>
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus(),
  );
});
