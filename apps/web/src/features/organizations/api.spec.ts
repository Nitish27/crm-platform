import { afterEach, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { organizationOptions } from './queries';
import { createOrganization, getOrganizations } from './api';
import { queryClient } from '../../app/query-client';

afterEach(() => {
  queryClient.clear();
  vi.unstubAllGlobals();
});
it('keeps tenant cache keys distinct by account and organization', () => {
  expect(
    organizationOptions('account-a', 'organization-a').queryKey,
  ).not.toEqual(organizationOptions('account-b', 'organization-a').queryKey);
  expect(
    organizationOptions('account-a', 'organization-a').queryKey,
  ).not.toEqual(organizationOptions('account-a', 'organization-b').queryKey);
});
it('cancels directory transport instead of converting cancellation into an API error', async () => {
  const controller = new AbortController();
  controller.abort();
  vi.stubGlobal(
    'fetch',
    vi.fn().mockRejectedValue(new DOMException('Aborted', 'AbortError')),
  );
  await expect(
    getOrganizations('', undefined, controller.signal),
  ).rejects.toMatchObject({ name: 'AbortError' });
});
it('uses the existing session-bound CSRF flow for organization creation and parses safe field errors', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: null,
          session: null,
          csrfToken: `${'a'.repeat(64)}.${'b'.repeat(64)}`,
        }),
        { status: 200 },
      ),
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: 409,
          code: 'SLUG_UNAVAILABLE',
          detail: 'Choose another identifier.',
          fields: { slug: 'Unavailable.' },
        }),
        { status: 409 },
      ),
    );
  vi.stubGlobal('fetch', fetcher);
  await expect(
    createOrganization({
      name: 'Workspace',
      slug: 'workspace-a',
      timeZone: 'UTC',
      requestKey: randomUUID(),
    }),
  ).rejects.toMatchObject({
    code: 'SLUG_UNAVAILABLE',
    fields: { slug: 'Unavailable.' },
  });
  expect(fetcher.mock.calls[1]?.[0]).toBe('/api/v1/organizations');
  expect(fetcher.mock.calls[1]?.[1]).toMatchObject({
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-CSRF-Token': `${'a'.repeat(64)}.${'b'.repeat(64)}` },
  });
});
