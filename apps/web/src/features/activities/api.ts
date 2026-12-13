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
  type TaskState,
} from '@crm/contracts';
import { queryOptions } from '@tanstack/react-query';
import { authenticatedMutation, readApi, readBlobApi } from '../auth/api';
import type { Scope } from '../collaboration/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmReadKey } from '../crm/queries';

const root = (scope: Scope) =>
  `organizations/${encodeURIComponent(scope.organizationId)}/activities`;
const entry = (scope: Scope, id: string) =>
  root(scope) + '/' + encodeURIComponent(id);

type ActivityFilters = {
  q: string;
  cursor: string | undefined;
  record: ActivityRecord | undefined;
  kind: ActivityKind | undefined;
  taskState: TaskState | undefined;
  mine: boolean;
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
      if (filters.taskState) params.set('taskState', filters.taskState);
      if (filters.mine) params.set('mine', 'true');
      // Open work reads best in the order it falls due.
      if (filters.mine && filters.taskState !== 'completed')
        params.set('sort', 'due');
      return readApi(
        root(scope) + '?' + params.toString(),
        activityListSchema,
        signal,
      );
    },
    retry: false,
  });

export const createActivity = (scope: Scope, input: ActivityInput) =>
  authenticatedMutation(root(scope), input, activityResultSchema);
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
  authenticatedMutation(root(scope) + '/files', input, activityResultSchema);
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
        root(scope) + '/conversation-summary/access',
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
    root(scope) + '/conversation-summary/draft',
    source,
    conversationSummaryDraftSchema,
  );
export const saveConversationSummary = (
  scope: Scope,
  approval: ConversationSummaryApproval,
) =>
  authenticatedMutation(
    root(scope) + '/conversation-summary/approve',
    approval,
    activityResultSchema,
  );
