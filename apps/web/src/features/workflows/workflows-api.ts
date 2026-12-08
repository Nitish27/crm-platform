import { queryOptions } from '@tanstack/react-query';
import {
  aiWorkflowAccessSchema,
  aiWorkflowDraftSchema,
  successSchema,
  workflowListSchema,
  workflowResultSchema,
  workflowRunsSchema,
  type WorkflowInput,
  type WorkflowState,
} from '@crm/contracts';
import { authenticatedMutation, readApi } from '../auth/api';
import type { Scope } from '../collaboration/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmReadKey } from '../crm/queries';

const path = (scope: Scope) =>
  `organizations/${encodeURIComponent(scope.organizationId)}/workflows`;
const detail = (scope: Scope, id: string) =>
  path(scope) + '/' + encodeURIComponent(id);
export const workflowOptions = (scope: CollaborationContext) =>
  queryOptions({
    queryKey: [...crmReadKey(scope), 'workflows'],
    queryFn: ({ signal }) => readApi(path(scope), workflowListSchema, signal),
    retry: false,
  });
export const aiWorkflowAccessOptions = (scope: CollaborationContext) =>
  queryOptions({
    queryKey: [
      ...crmReadKey(scope),
      'ai-workflow-access',
      scope.access.membershipId,
      [...scope.access.permissions].sort().join(','),
    ],
    queryFn: ({ signal }) =>
      readApi(path(scope) + '/generate/access', aiWorkflowAccessSchema, signal),
    retry: false,
  });
export const generateWorkflow = (scope: Scope, query: string) =>
  authenticatedMutation(
    path(scope) + '/generate',
    { query },
    aiWorkflowDraftSchema,
  );

export const workflowDetailOptions = (
  scope: CollaborationContext,
  id: string,
) =>
  queryOptions({
    queryKey: [...crmReadKey(scope), 'workflow', id],
    queryFn: ({ signal }) =>
      readApi(detail(scope, id), workflowResultSchema, signal),
    retry: false,
  });
export const workflowRunOptions = (
  scope: CollaborationContext,
  id: string,
  cursor?: string,
) =>
  queryOptions({
    queryKey: [...crmReadKey(scope), 'workflow', id, 'runs', cursor ?? null],
    queryFn: ({ signal }) =>
      readApi(
        detail(scope, id) +
          '/runs' +
          (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''),
        workflowRunsSchema,
        signal,
      ),
    refetchInterval: cursor ? false : 4000,
    retry: false,
  });
export const createWorkflow = (scope: Scope, input: WorkflowInput) =>
  authenticatedMutation(path(scope), input, workflowResultSchema);
export const editWorkflow = (
  scope: Scope,
  id: string,
  input: WorkflowInput & { revision: number },
) =>
  authenticatedMutation(
    detail(scope, id),
    input,
    workflowResultSchema,
    'PATCH',
  );
export const setWorkflowState = (
  scope: Scope,
  id: string,
  input: WorkflowState,
) =>
  authenticatedMutation(
    detail(scope, id) + '/state',
    input,
    workflowResultSchema,
    'PATCH',
  );
export const commandWorkflowRun = (
  scope: Scope,
  id: string,
  runId: string,
  command: 'approve' | 'retry',
) =>
  authenticatedMutation(
    detail(scope, id) + '/runs/' + encodeURIComponent(runId) + '/' + command,
    {},
    successSchema,
  );
