import { queryOptions } from '@tanstack/react-query';
import {
  mcpSettingsSchema,
  mcpSupportAccessSchema,
  mcpSupportResultsSchema,
  successSchema,
  type McpGrantInput,
} from '@crm/contracts';
import { authenticatedMutation, readApi } from '../auth/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmReadKey } from '../crm/queries';

const path = (scope: CollaborationContext) =>
  `organizations/${encodeURIComponent(scope.organizationId)}/mcp`;

export const mcpSettingsOptions = (scope: CollaborationContext) =>
  queryOptions({
    queryKey: [...crmReadKey(scope), 'mcp-settings'],
    queryFn: ({ signal }) =>
      readApi(path(scope) + '/settings', mcpSettingsSchema, signal),
    retry: false,
  });
export const mcpSupportAccessOptions = (scope: CollaborationContext) =>
  queryOptions({
    queryKey: [...crmReadKey(scope), 'mcp-support-access'],
    queryFn: ({ signal }) =>
      readApi(path(scope) + '/support/access', mcpSupportAccessSchema, signal),
    retry: false,
  });
export const approveMcpGrant = (
  scope: CollaborationContext,
  input: McpGrantInput,
) => authenticatedMutation(path(scope) + '/grants', input, successSchema);
export const revokeMcpGrant = (scope: CollaborationContext, id: string) =>
  authenticatedMutation(
    path(scope) + '/grants/' + encodeURIComponent(id),
    {},
    successSchema,
    'DELETE',
  );
export const setMcpSupport = (scope: CollaborationContext, enabled: boolean) =>
  authenticatedMutation(
    path(scope) + '/support',
    { enabled },
    successSchema,
    'PUT',
  );
export const searchMcpSupport = (scope: CollaborationContext, query: string) =>
  authenticatedMutation(
    path(scope) + '/support/search',
    { query },
    mcpSupportResultsSchema,
  );
