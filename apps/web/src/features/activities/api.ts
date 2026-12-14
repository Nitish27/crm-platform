import {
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
  type ConversationSummaryInput,
  type ConversationSummaryApproval,
} from '@crm/contracts';
import { queryOptions } from '@tanstack/react-query';
import { authenticatedMutation, readApi, readBlobApi } from '../auth/api';
import type { Scope } from '../collaboration/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmReadKey } from '../crm/queries';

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

export const createActivity = (scope: Scope, input: ActivityInput) =>
  authenticatedMutation(activitiesRoot(scope), input, activityResultSchema);
export const updateActivity = (
  scope: Scope,
  id: string,
  input: ActivityUpdate,
) =>
  authenticatedMutation(entry(scope, id), input, activityResultSchema, 'PATCH');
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
