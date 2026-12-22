import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../app/query-client';
import { leadView } from '../../test/lead-fixtures';
import {
  context,
  requests,
  respond,
  startWorkspace,
} from '../../test/workspace';
import { useLeadStatus } from './use-lead-status';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@crm/ui', async (original) => ({
  ...(await original<typeof import('@crm/ui')>()),
  toast,
}));

const uuid = (n: number) => `00000000-0000-4000-8000-0000000005${n}`;
const dana = leadView({ id: uuid(10), revision: 2, status: 'ATTEMPTING' });
const sam = leadView({
  id: uuid(11),
  firstName: 'Sam',
  lastName: 'Ortiz',
  revision: 5,
  status: 'ATTEMPTING',
});
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);
const batches = () =>
  requests.filter(({ url }) => url.endsWith('/leads/status'));

beforeEach(() => {
  startWorkspace();
  toast.success.mockClear();
  toast.error.mockClear();
});

it('moves several leads together and undoes the move', async () => {
  const { result } = renderHook(() => useLeadStatus(context), { wrapper });
  act(() => result.current.move([dana, sam], 'CONNECTED'));
  await waitFor(() => expect(toast.success).toHaveBeenCalled());
  const [message, options] = toast.success.mock.calls[0] as [
    string,
    { duration: number; action: { label: string; onClick: () => void } },
  ];
  expect(message).toBe('2 leads moved to Connected');
  expect(options.duration).toBe(10_000);
  expect(batches()[0]?.body).toEqual({
    leads: [
      { id: uuid(10), revision: 2 },
      { id: uuid(11), revision: 5 },
    ],
    status: 'CONNECTED',
  });

  expect(options.action.label).toBe('Undo');
  act(() => options.action.onClick());
  await waitFor(() => expect(batches()).toHaveLength(2));
  expect(batches()[1]?.body).toEqual({
    leads: [
      { id: uuid(10), revision: 3 },
      { id: uuid(11), revision: 6 },
    ],
    status: 'ATTEMPTING',
  });
});

it('says who changed first when a batch conflicts', async () => {
  respond('leadStatus', () =>
    Response.json(
      {
        status: 409,
        code: 'CRM_RECORD_CONFLICT',
        detail: 'This record changed. Reload it and try again.',
      },
      { status: 409 },
    ),
  );
  const { result } = renderHook(() => useLeadStatus(context), { wrapper });
  act(() => result.current.move([dana, sam], 'CONNECTED'));
  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith(
      'Not changed: someone else changed one of these leads first.',
    ),
  );
  expect(toast.success).not.toHaveBeenCalled();
});

it('does not offer to undo a reopen', async () => {
  const closed = leadView({
    id: uuid(12),
    revision: 4,
    status: 'DISQUALIFIED',
  });
  const { result } = renderHook(() => useLeadStatus(context), { wrapper });
  act(() => result.current.move([closed, dana], 'NEW'));
  await waitFor(() => expect(toast.success).toHaveBeenCalled());
  const [, options] = toast.success.mock.calls[0] as [string, object];
  expect(options).not.toHaveProperty('action');
});
