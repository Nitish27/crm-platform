import { queryOptions, useQuery } from '@tanstack/react-query';
import {
  platformAccessSchema,
  platformOverviewSchema,
  platformWorkspaceSchema,
  platformWorkspacesSchema,
  successSchema,
  type PlatformAction,
  type PlatformDirectoryQuery,
  type PlatformRole,
} from '@crm/contracts';
import {
  authenticatedMutation,
  authSessionOptions,
  readApi,
} from '../auth/api';

export function usePlatformRole() {
  const account = useQuery(authSessionOptions);
  const userId = account.data?.user?.id ?? '';
  return useQuery({
    queryKey: ['account', userId, 'platform-role'],
    queryFn: ({ signal }) =>
      readApi('platform/access', platformAccessSchema, signal),
    enabled: Boolean(userId),
    staleTime: 15_000,
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchInterval: 60_000,
  });
}

export const platformKey = (userId: string) =>
  ['account', userId, 'platform'] as const;
export type Operator = { userId: string; role: PlatformRole };
const workspacePath = (id: string) =>
  'platform/workspaces/' + encodeURIComponent(id);

export const platformOverviewOptions = ({ userId, role }: Operator) =>
  queryOptions({
    queryKey: [...platformKey(userId), role, 'overview'],
    queryFn: ({ signal }) =>
      readApi('platform/overview', platformOverviewSchema, signal),
    retry: false,
  });
export const platformDirectoryOptions = (
  { userId, role }: Operator,
  filters: PlatformDirectoryQuery,
) =>
  queryOptions({
    queryKey: [...platformKey(userId), role, 'workspaces', filters],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        q: filters.q,
        state: filters.state,
      });
      if (filters.cursor) params.set('cursor', filters.cursor);
      return readApi(
        'platform/workspaces?' + params,
        platformWorkspacesSchema,
        signal,
      );
    },
    retry: false,
  });
export const platformWorkspaceOptions = (
  { userId, role }: Operator,
  id: string,
) =>
  queryOptions({
    queryKey: [...platformKey(userId), role, 'workspace', id],
    queryFn: ({ signal }) =>
      readApi(workspacePath(id), platformWorkspaceSchema, signal),
    retry: false,
  });
export const runPlatformAction = (id: string, action: PlatformAction) =>
  authenticatedMutation(workspacePath(id) + '/actions', action, successSchema);
