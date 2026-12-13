import { queryOptions } from '@tanstack/react-query';
import {
  crmAssistantAccessSchema,
  crmAssistantResultsSchema,
} from '@crm/contracts';
import { authenticatedMutation, readApi } from '../auth/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmReadKey } from '../crm/queries';

const path = (scope: CollaborationContext) =>
  `organizations/${encodeURIComponent(scope.organizationId)}/assistant`;
export const assistantAccessOptions = (scope: CollaborationContext) =>
  queryOptions({
    queryKey: [
      ...crmReadKey(scope),
      'assistant-access',
      scope.access.membershipId,
      [...scope.access.permissions].sort().join(','),
    ],
    queryFn: ({ signal }) =>
      readApi(path(scope) + '/access', crmAssistantAccessSchema, signal),
    retry: false,
  });
export const askAssistant = (scope: CollaborationContext, query: string) =>
  authenticatedMutation(path(scope), { query }, crmAssistantResultsSchema);
