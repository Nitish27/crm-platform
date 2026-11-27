import { afterEach, expect, it, vi } from 'vitest';
import { getAccess, getMembers } from './api';
import { queryClient } from '../../app/query-client';

const id = 'cf41514f-d5ab-464f-bbed-3af13658db54';
const scope = { userId: id, organizationId: id };
afterEach(() => {
  queryClient.clear();
  vi.unstubAllGlobals();
});
it('rejects member responses that expose credential fields', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({
            total: 1,
            nextCursor: null,
            members: [
              {
                id,
                user: {
                  id,
                  name: 'Colleague',
                  email: 'colleague@example.test',
                  passwordHash: 'private',
                },
                role: { id, key: 'VIEWER', name: 'Viewer' },
                joinedAt: '2026-11-27T00:00:00.000Z',
                status: 'ACTIVE',
                teams: [],
                canChangeRole: false,
                canRemove: false,
                lastOwner: false,
              },
            ],
          }),
          { status: 200 },
        ),
      ),
  );
  await expect(getMembers(scope)).rejects.toThrow('unexpected response');
});
it('rejects unknown grants instead of treating them as valid client permissions', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({
            organizationId: id,
            membershipId: id,
            role: { id, key: 'VIEWER', name: 'Viewer' },
            permissions: ['members.*'],
            assignableRoles: [],
          }),
          { status: 200 },
        ),
      ),
  );
  await expect(getAccess(scope)).rejects.toThrow('unexpected response');
});
