import { queryOptions } from '@tanstack/react-query';
import { todaySchema } from '@crm/contracts';
import { readApi } from '../auth/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmReadKey } from '../crm/queries';

/** Shared by Home and the task count in the navigation. */
export const todayOptions = (scope: CollaborationContext) =>
  queryOptions({
    queryKey: [
      ...crmReadKey(scope),
      'today',
      [...scope.access.permissions].sort().join(','),
    ],
    queryFn: ({ signal }) =>
      readApi(
        `organizations/${encodeURIComponent(scope.organizationId)}/today`,
        todaySchema,
        signal,
      ),
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    retry: false,
  });
