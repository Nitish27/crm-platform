import { screen, within } from '@testing-library/react';
import { Outlet } from '@tanstack/react-router';
import { beforeEach, expect, it } from 'vitest';
import type { LeadHistory } from '@crm/contracts';
import { leadView } from '../../test/lead-fixtures';
import {
  answer,
  context,
  renderAt,
  startWorkspace,
} from '../../test/workspace';
import { LeadHistory as History } from './lead-history';

const uuid = (n: number) => `00000000-0000-4000-8000-0000000008${n}`;
const shell = () => (
  <main id="main">
    <Outlet />
  </main>
);
const history: LeadHistory = {
  changes: [
    {
      id: uuid(13),
      from: 'DISQUALIFIED',
      to: 'NEW',
      cause: 'REOPEN',
      actorName: 'Automation',
      reason: null,
      at: '2026-12-16T00:05:00.000Z',
    },
    {
      id: uuid(12),
      from: 'ATTEMPTING',
      to: 'DISQUALIFIED',
      cause: 'MEMBER',
      actorName: 'Priya Novak',
      reason: { id: uuid(20), name: 'Bad timing' },
      at: '2026-12-15T10:00:00.000Z',
    },
    {
      id: uuid(11),
      from: 'NEW',
      to: 'ATTEMPTING',
      cause: 'ACTIVITY',
      actorName: 'Priya Novak',
      reason: null,
      at: '2026-12-14T09:06:00.000Z',
    },
    {
      id: uuid(10),
      from: null,
      to: 'NEW',
      cause: 'CREATED',
      actorName: null,
      reason: null,
      at: '2026-12-14T09:00:00.000Z',
    },
  ],
};

beforeEach(() => startWorkspace());

it('describes each move with its cause and who made it', async () => {
  answer('leadHistory', history);
  renderAt(shell, () => <History context={context} leadId={leadView().id} />);

  const list = await screen.findByRole('list', { name: 'Status history' });
  expect(
    within(list)
      .getAllByRole('listitem')
      .map((item) => item.textContent),
  ).toEqual([
    'Disqualified → New · scheduled reopenDec 16, 2026, 12:05 AM',
    'Attempting → Disqualified · by Priya Novak · Bad timingDec 15, 2026, 10:00 AM',
    'New → Attempting · after a call or meeting · by Priya NovakDec 14, 2026, 9:06 AM',
    'Added as NewDec 14, 2026, 9:00 AM',
  ]);
});

it('says so when nothing has moved yet', async () => {
  renderAt(shell, () => <History context={context} leadId={leadView().id} />);
  expect(await screen.findByText('No status changes yet.')).toBeVisible();
});
