import { afterEach, expect, it, vi } from 'vitest';
import { getAuthSession, logout, authSessionOptions } from './api';
import { queryClient } from '../../app/query-client';

afterEach(() => {
  queryClient.clear();
  vi.unstubAllGlobals();
});

it('clears account state once logout succeeds even if the next connection fails', async () => {
  const view = {
    user: {
      id: '5fd3a80a-2539-4059-9413-74aa7bc622d0',
      name: 'Account user',
      email: 'account@example.test',
      emailVerified: true as const,
      createdAt: '2026-11-27T00:00:00.000Z',
    },
    session: {
      id: '1db6a188-7698-4d00-ae33-68e2b2edb362',
      expiresAt: '2026-11-27T08:00:00.000Z',
    },
    csrfToken: `${'a'.repeat(64)}.${'b'.repeat(64)}`,
  };
  queryClient.setQueryData(authSessionOptions.queryKey, view);
  queryClient.setQueryData(['organizations', view.user.id], { private: true });
  queryClient.setQueryData(['tenant', view.user.id, 'workspace-a'], {
    private: true,
  });
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(view), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      )
      .mockRejectedValue(new Error('Connection lost')),
  );
  await expect(logout()).resolves.toBeUndefined();
  expect(
    queryClient.getQueryData<{ user: unknown }>(authSessionOptions.queryKey)
      ?.user,
  ).toBeNull();
  expect(
    queryClient.getQueryData(['organizations', view.user.id]),
  ).toBeUndefined();
  expect(
    queryClient.getQueryData(['tenant', view.user.id, 'workspace-a']),
  ).toBeUndefined();
});
it('rejects authentication data that exposes unexpected credential fields', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: null,
          session: null,
          csrfToken: `${'a'.repeat(64)}.${'b'.repeat(64)}`,
          passwordHash: 'private',
        }),
        { status: 200 },
      ),
    ),
  );
  await expect(getAuthSession()).rejects.toThrow('unexpected response');
});
