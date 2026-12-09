import { queryOptions } from '@tanstack/react-query';
import {
  salesReportSchema,
  salesRecommendationAccessSchema,
  salesRecommendationsSchema,
  salesTargetResultSchema,
  type SalesReportQuery,
  type SalesTargetInput,
} from '@crm/contracts';
import { authenticatedMutation, readApi } from '../auth/api';
import type { Scope } from '../collaboration/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmReadKey } from '../crm/queries';

const salesRoot = (scope: Scope) =>
  `organizations/${encodeURIComponent(scope.organizationId)}/sales`;

export const salesReportOptions = (
  scope: CollaborationContext,
  filters: SalesReportQuery,
) =>
  queryOptions({
    queryKey: [...crmReadKey(scope), 'sales', filters.month, filters.currency],
    queryFn: ({ signal }) =>
      readApi(
        salesRoot(scope) + '/report?' + new URLSearchParams(filters).toString(),
        salesReportSchema,
        signal,
      ),
    retry: false,
  });

export const saveSalesTarget = (scope: Scope, input: SalesTargetInput) =>
  authenticatedMutation(
    salesRoot(scope) + '/target',
    input,
    salesTargetResultSchema,
    'PUT',
  );

export const salesRecommendationsAccessOptions = (
  scope: CollaborationContext,
) =>
  queryOptions({
    queryKey: [
      ...crmReadKey(scope),
      'sales-recommendation-access',
      scope.access.membershipId,
    ],
    queryFn: ({ signal }) =>
      readApi(
        salesRoot(scope) + '/recommendations/access',
        salesRecommendationAccessSchema,
        signal,
      ),
    retry: false,
  });

export const generateSalesRecommendations = (
  scope: Scope,
  input: SalesReportQuery,
) =>
  authenticatedMutation(
    salesRoot(scope) + '/recommendations',
    input,
    salesRecommendationsSchema,
  );
