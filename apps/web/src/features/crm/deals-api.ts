import {
  dealListSchema,
  dealResultSchema,
  dealRiskResponseSchema,
  prioritizedDealRiskSchema,
  pipelineListSchema,
  pipelineResultSchema,
  successSchema,
  type CrmOwnerFilter,
  type DealInput,
  type DealMove,
  type DealUpdate,
  type PipelineInput,
  type PipelineUpdate,
} from '@crm/contracts';
import { queryOptions } from '@tanstack/react-query';
import { authenticatedMutation, readApi } from '../auth/api';
import type { Scope } from '../collaboration/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmRoot } from './api';
import { crmReadKey } from './queries';

const dealPath = (scope: Scope, id: string) =>
  crmRoot(scope, 'deals') + '/' + encodeURIComponent(id);
const pipelinePath = (scope: Scope, id: string) =>
  crmRoot(scope, 'pipelines') + '/' + encodeURIComponent(id);
export const pipelinesOptions = (scope: CollaborationContext) =>
  queryOptions({
    queryKey: [...crmReadKey(scope), 'pipelines'],
    queryFn: ({ signal }) =>
      readApi(crmRoot(scope, 'pipelines'), pipelineListSchema, signal),
    retry: false,
  });
export const dealOptions = (scope: CollaborationContext, id: string) =>
  queryOptions({
    queryKey: [...crmReadKey(scope), 'deal', id],
    queryFn: ({ signal }) =>
      readApi(dealPath(scope, id), dealResultSchema, signal),
    retry: false,
  });
export const dealRiskOptions = (
  scope: CollaborationContext,
  id: string,
  revision: number,
) =>
  queryOptions({
    queryKey: [
      ...crmReadKey(scope),
      'deal-risk',
      scope.access.membershipId,
      scope.access.permissions.includes('activities.read'),
      id,
      revision,
    ],
    queryFn: ({ signal }) =>
      readApi(dealPath(scope, id) + '/risk', dealRiskResponseSchema, signal),
    retry: false,
  });
export const prioritizeDealRisk = (
  scope: Scope,
  id: string,
  revision: number,
) =>
  authenticatedMutation(
    dealPath(scope, id) + '/risk',
    { revision },
    prioritizedDealRiskSchema,
  );

export const stageDealsOptions = (
  scope: CollaborationContext,
  pipelineId: string,
  stageId: string,
  q: string,
  owner: CrmOwnerFilter | undefined,
  cursor?: string,
) =>
  queryOptions({
    queryKey: [
      ...crmReadKey(scope),
      'stage-deals',
      pipelineId,
      stageId,
      q,
      owner ?? null,
      cursor ?? null,
    ],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        pipelineId,
        stageId,
        q,
        limit: '20',
      });
      if (owner) params.set('owner', owner);
      if (cursor) params.set('cursor', cursor);
      return readApi(
        crmRoot(scope, 'deals') + '?' + params.toString(),
        dealListSchema,
        signal,
      );
    },
    retry: false,
  });
export const createDeal = (scope: Scope, input: DealInput) =>
  authenticatedMutation(crmRoot(scope, 'deals'), input, dealResultSchema);
export const editDeal = (scope: Scope, id: string, input: DealUpdate) =>
  authenticatedMutation(dealPath(scope, id), input, dealResultSchema, 'PATCH');
export const moveDeal = (scope: Scope, id: string, input: DealMove) =>
  authenticatedMutation(
    dealPath(scope, id) + '/move',
    input,
    dealResultSchema,
    'PATCH',
  );
export const addPipeline = (scope: Scope, input: PipelineInput) =>
  authenticatedMutation(
    crmRoot(scope, 'pipelines'),
    input,
    pipelineResultSchema,
  );
export const editPipeline = (scope: Scope, id: string, input: PipelineUpdate) =>
  authenticatedMutation(
    pipelinePath(scope, id),
    input,
    pipelineResultSchema,
    'PATCH',
  );
export const deletePipeline = (scope: Scope, id: string, revision: number) =>
  authenticatedMutation(
    pipelinePath(scope, id),
    { revision },
    successSchema,
    'DELETE',
  );
