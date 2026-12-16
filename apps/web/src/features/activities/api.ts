import {
  activityCountsSchema,
  activityListSchema,
  activityResultSchema,
  conversationSummaryAccessSchema,
  conversationSummaryDraftSchema,
  successSchema,
  type ActivityFileInput,
  type ActivityInput,
  type ActivityKind,
  type ActivityRecord,
  type ActivityUpdate,
  type ActivityView,
  type ConversationSummaryInput,
  type ConversationSummaryApproval,
} from '@crm/contracts';
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { authenticatedMutation, readApi, readBlobApi } from '../auth/api';
import type { Scope } from '../collaboration/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmReadKey } from '../crm/queries';
import type { FeedQuery } from './activity-search';

export const activitiesRoot = (scope: Scope) =>
  `organizations/${encodeURIComponent(scope.organizationId)}/activities`;
const entry = (scope: Scope, id: string) =>
  activitiesRoot(scope) + '/' + encodeURIComponent(id);

type ActivityFilters = {
  q: string;
  cursor: string | undefined;
  record: ActivityRecord | undefined;
  kind: ActivityKind | undefined;
};

export const activityOptions = (
  scope: CollaborationContext,
  filters: ActivityFilters,
) =>
  queryOptions({
    queryKey: [
      ...crmReadKey(scope),
      'activities',
      scope.access.permissions.includes('leads.read'),
      scope.access.permissions.includes('deals.read'),
      scope.access.permissions.includes('pipelines.read'),
      filters,
    ],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ q: filters.q, limit: '20' });
      if (filters.cursor) params.set('cursor', filters.cursor);
      if (filters.record) {
        params.set('recordKind', filters.record.kind);
        params.set('recordId', filters.record.id);
      }
      if (filters.kind) params.set('kind', filters.kind);
      return readApi(
        activitiesRoot(scope) + '?' + params.toString(),
        activityListSchema,
        signal,
      );
    },
    retry: false,
  });

/** What a feed shows: the page's filters, or one record's timeline. */
export type FeedFilters = FeedQuery & {
  q?: string;
  record?: ActivityRecord;
  /** With a company or contact, also its contacts' and deals' activity. */
  related?: boolean;
};

const feedKey = (scope: CollaborationContext) => [
  ...crmReadKey(scope),
  'activities',
  scope.access.permissions.includes('leads.read'),
  scope.access.permissions.includes('deals.read'),
  scope.access.permissions.includes('pipelines.read'),
];

function feedParams({ record, related, q, ...filters }: FeedFilters) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (record) {
    params.set('recordKind', record.kind);
    params.set('recordId', record.id);
    if (related) params.set('related', 'true');
  }
  for (const [name, value] of Object.entries(filters))
    if (value) params.set(name, value);
  return params;
}

export const activityFeedOptions = (
  scope: CollaborationContext,
  filters: FeedFilters,
) =>
  infiniteQueryOptions({
    queryKey: [...feedKey(scope), 'feed', filters],
    queryFn: ({ signal, pageParam }) => {
      const params = feedParams(filters);
      params.set('limit', '30');
      if (pageParam) params.set('cursor', pageParam);
      return readApi(
        `${activitiesRoot(scope)}?${params.toString()}`,
        activityListSchema,
        signal,
      );
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    retry: false,
  });

/** Counts for the type chips, under every filter except type. */
export const activityCountsOptions = (
  scope: CollaborationContext,
  filters: FeedFilters,
) => {
  const params = feedParams(filters);
  params.delete('kind');
  return queryOptions({
    queryKey: [...feedKey(scope), 'counts', params.toString()],
    queryFn: ({ signal }) =>
      readApi(
        `${activitiesRoot(scope)}/counts?${params.toString()}`,
        activityCountsSchema,
        signal,
      ),
    retry: false,
  });
};

/** A record's open tasks, soonest first. */
export const upNextOptions = (
  scope: CollaborationContext,
  record: ActivityRecord,
) =>
  queryOptions({
    queryKey: [...feedKey(scope), 'up-next', record],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        recordKind: record.kind,
        recordId: record.id,
        kind: 'TASK',
        taskState: 'open',
        sort: 'due',
        limit: '5',
      });
      return readApi(
        `${activitiesRoot(scope)}?${params.toString()}`,
        activityListSchema,
        signal,
      );
    },
    retry: false,
  });

/** The note pinned to the top of a record, if any. */
export const pinnedNoteOptions = (
  scope: CollaborationContext,
  record: ActivityRecord,
) =>
  queryOptions({
    queryKey: [...feedKey(scope), 'pinned', record],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        recordKind: record.kind,
        recordId: record.id,
        kind: 'NOTE',
        pinned: 'true',
        limit: '1',
      });
      return readApi(
        `${activitiesRoot(scope)}?${params.toString()}`,
        activityListSchema,
        signal,
      );
    },
    retry: false,
  });

export const readActivityOptions = (scope: CollaborationContext, id: string) =>
  queryOptions({
    queryKey: [...feedKey(scope), 'one', id],
    queryFn: ({ signal }) =>
      readApi(entry(scope, id), activityResultSchema, signal),
    retry: false,
  });

export const createActivity = (scope: Scope, input: ActivityInput) =>
  authenticatedMutation(activitiesRoot(scope), input, activityResultSchema);
export const updateActivity = (
  scope: Scope,
  id: string,
  input: ActivityUpdate,
) =>
  authenticatedMutation(entry(scope, id), input, activityResultSchema, 'PATCH');
export const pinActivity = (
  scope: Scope,
  activity: ActivityView,
  pinned: boolean,
) =>
  updateActivity(scope, activity.id, {
    kind: 'NOTE',
    revision: activity.revision,
    pinned,
  });
export const deleteActivity = (scope: Scope, id: string, revision: number) =>
  authenticatedMutation(
    entry(scope, id),
    { revision },
    successSchema,
    'DELETE',
  );
export const uploadActivity = (scope: Scope, input: ActivityFileInput) =>
  authenticatedMutation(
    activitiesRoot(scope) + '/files',
    input,
    activityResultSchema,
  );
export const downloadActivity = (scope: Scope, id: string) =>
  readBlobApi(entry(scope, id) + '/file');

export const summaryAccessOptions = (scope: CollaborationContext) =>
  queryOptions({
    queryKey: [
      ...crmReadKey(scope),
      'conversation-summary-access',
      scope.access.membershipId,
    ],
    queryFn: ({ signal }) =>
      readApi(
        activitiesRoot(scope) + '/conversation-summary/access',
        conversationSummaryAccessSchema,
        signal,
      ),
    enabled: scope.access.permissions.includes('activities.write'),
    retry: false,
  });

export const generateConversationSummary = (
  scope: Scope,
  source: ConversationSummaryInput,
) =>
  authenticatedMutation(
    activitiesRoot(scope) + '/conversation-summary/draft',
    source,
    conversationSummaryDraftSchema,
  );
export const saveConversationSummary = (
  scope: Scope,
  approval: ConversationSummaryApproval,
) =>
  authenticatedMutation(
    activitiesRoot(scope) + '/conversation-summary/approve',
    approval,
    activityResultSchema,
  );
