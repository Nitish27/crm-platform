import {
  activityListSchema,
  activityResultSchema,
  taskSummarySchema,
} from '@crm/contracts';
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { activitiesRoot } from '../activities/api';
import { readApi } from '../auth/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmReadKey } from '../crm/queries';
import type { TaskFilter } from './task-groups';

const key = (scope: CollaborationContext) =>
  [
    ...crmReadKey(scope),
    'tasks',
    scope.access.membershipId,
    [...scope.access.permissions].sort().join(','),
  ] as const;

/** One group of tasks. A group whose filter matches nothing is never read. */
export const taskListOptions = (
  scope: CollaborationContext,
  filter: TaskFilter | null,
  q: string,
) =>
  infiniteQueryOptions({
    queryKey: [...key(scope), 'list', filter, q],
    queryFn: ({ signal, pageParam }) => {
      const params = new URLSearchParams({ kind: 'TASK', limit: '20', q });
      for (const [name, value] of Object.entries(filter ?? {}))
        params.set(name, String(value));
      if (pageParam) params.set('cursor', pageParam);
      return readApi(
        `${activitiesRoot(scope)}?${params.toString()}`,
        activityListSchema,
        signal,
      );
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    enabled: filter !== null,
    retry: false,
  });

export const taskSummaryOptions = (
  scope: CollaborationContext,
  who: 'mine' | 'all',
) =>
  queryOptions({
    queryKey: [...key(scope), 'summary', who],
    queryFn: ({ signal }) =>
      readApi(
        `${activitiesRoot(scope)}/tasks/summary?scope=${who}`,
        taskSummarySchema,
        signal,
      ),
    // Keeps the day current on a page that stays open.
    refetchInterval: 5 * 60_000,
    retry: false,
  });

export const taskOptions = (scope: CollaborationContext, id: string) =>
  queryOptions({
    queryKey: [...key(scope), 'one', id],
    queryFn: ({ signal }) =>
      readApi(
        `${activitiesRoot(scope)}/${encodeURIComponent(id)}`,
        activityResultSchema,
        signal,
      ),
    retry: false,
  });
