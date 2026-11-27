import { queryOptions, useQuery } from '@tanstack/react-query';
import { create } from 'zustand';
import { queryClient } from '../../app/query-client';
import { authSessionOptions } from '../auth/api';
import { getOrganization, getOrganizations } from './api';

export const useWorkspaceTransition = create<{ pending: boolean }>(() => ({
  pending: false,
}));
export const organizationsOptions = (userId: string, q = '', cursor?: string) =>
  queryOptions({
    queryKey: ['organizations', userId, 'directory', q, cursor ?? null],
    queryFn: ({ signal }) => getOrganizations(q, cursor, signal),
    staleTime: 15000,
    retry: false,
    refetchOnWindowFocus: 'always' as const,
    refetchInterval: 60000,
  });
export const organizationOptions = (userId: string, organizationId: string) =>
  queryOptions({
    queryKey: ['tenant', userId, organizationId, 'summary'],
    queryFn: ({ signal }) => getOrganization(organizationId, signal),
    retry: false,
  });
export function useOrganizationDirectory() {
  const auth = useQuery(authSessionOptions);
  const pending = useWorkspaceTransition((state) => state.pending);
  return useQuery({
    ...organizationsOptions(auth.data?.user?.id ?? ''),
    enabled: Boolean(auth.data?.user) && !pending,
  });
}
function announceWorkspaceChange() {
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel('crm:workspace');
  channel.postMessage('changed');
  channel.close();
}
// Serialize cross-tab refreshes with local mutations. Never allow an old response to repaint a new scope.
let queue: Promise<unknown> = Promise.resolve();
export function changeWorkspace<T>(
  userId: string,
  action: () => Promise<T>,
  broadcast = true,
): Promise<T> {
  const job = queue
    .catch(() => undefined)
    .then(async () => {
      useWorkspaceTransition.setState({ pending: true });
      try {
        for (const key of ['tenant', 'organizations']) {
          await queryClient.cancelQueries({ queryKey: [key] });
          queryClient.removeQueries({ queryKey: [key] });
        }
        try {
          return await action();
        } finally {
          if (broadcast) announceWorkspaceChange();
          // Even a lost acknowledgement may have changed the server selection.
          if (
            queryClient.getQueryData<import('@crm/contracts').AuthSession>(
              authSessionOptions.queryKey,
            )?.user?.id === userId
          )
            await queryClient
              .fetchQuery({ ...organizationsOptions(userId), staleTime: 0 })
              .catch(() => undefined);
        }
      } finally {
        useWorkspaceTransition.setState({ pending: false });
      }
    });
  queue = job;
  return job;
}
