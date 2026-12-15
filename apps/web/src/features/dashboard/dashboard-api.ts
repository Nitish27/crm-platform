import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
} from '@tanstack/react-query';
import {
  DASHBOARD_ATTENTION_LIMIT,
  dashboardAttentionSchema,
  dashboardForecastSchema,
  dashboardLeadsSchema,
  dashboardOptionsSchema,
  dashboardPipelineSchema,
  dashboardPreferenceSchema,
  dashboardRecordsSchema,
  dashboardSummarySchema,
  dashboardTeamSchema,
  type DashboardFilters,
  type DashboardHorizon,
  type DashboardPreferenceInput,
  type DashboardQuery,
  type SalesSignal,
} from '@crm/contracts';
import type { z } from 'zod';
import { authenticatedMutation, readApi } from '../auth/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmReadKey } from '../crm/queries';

type Params = Record<string, string | number | undefined>;

const path = (
  { organizationId }: CollaborationContext,
  endpoint: string,
  params: Params = {},
) => {
  const query = new URLSearchParams(
    Object.entries(params).flatMap(([name, value]) =>
      value === undefined ? [] : [[name, String(value)]],
    ),
  ).toString();
  return `organizations/${encodeURIComponent(organizationId)}/dashboard/${endpoint}${query && '?' + query}`;
};
/** Under the CRM key, so every change to a record refreshes the numbers. */
const key = (scope: CollaborationContext, url: string) => [
  ...crmReadKey(scope),
  'dashboard',
  [...scope.access.permissions].sort().join(','),
  url,
];

function read<T>(
  scope: CollaborationContext,
  endpoint: string,
  schema: z.ZodType<T>,
  params?: Params,
) {
  const url = path(scope, endpoint, params);
  return queryOptions({
    queryKey: key(scope, url),
    queryFn: ({ signal }) => readApi(url, schema, signal),
    staleTime: 60_000,
    retry: false,
    placeholderData: keepPreviousData,
  });
}

export const optionsOptions = (scope: CollaborationContext) =>
  read(scope, 'options', dashboardOptionsSchema);
export const summaryOptions = (
  scope: CollaborationContext,
  query: DashboardQuery,
) => read(scope, 'summary', dashboardSummarySchema, query);
export const pipelineOptions = (
  scope: CollaborationContext,
  filters: DashboardFilters,
) => read(scope, 'pipeline', dashboardPipelineSchema, filters);
export const forecastOptions = (
  scope: CollaborationContext,
  filters: DashboardFilters,
  horizon: DashboardHorizon,
) => read(scope, 'forecast', dashboardForecastSchema, { ...filters, horizon });
export const leadsOptions = (
  scope: CollaborationContext,
  query: DashboardQuery,
) => read(scope, 'leads', dashboardLeadsSchema, query);
export const teamOptions = (
  scope: CollaborationContext,
  query: DashboardQuery,
) => read(scope, 'team', dashboardTeamSchema, query);
export const attentionOptions = (
  scope: CollaborationContext,
  filters: DashboardFilters,
  signal?: SalesSignal,
  limit = DASHBOARD_ATTENTION_LIMIT,
) =>
  read(scope, 'attention', dashboardAttentionSchema, {
    ...filters,
    signal,
    limit,
  });

export const recordsOptions = (scope: CollaborationContext, params: Params) => {
  const url = path(scope, 'records', params);
  return infiniteQueryOptions({
    queryKey: key(scope, url),
    queryFn: ({ signal, pageParam }) =>
      readApi(
        path(scope, 'records', { ...params, offset: pageParam }),
        dashboardRecordsSchema,
        signal,
      ),
    initialPageParam: 0,
    getNextPageParam: ({ nextOffset }) => nextOffset,
    retry: false,
  });
};

export const preferencesOptions = (scope: CollaborationContext) =>
  queryOptions({
    queryKey: [
      'tenant',
      scope.userId,
      scope.organizationId,
      'dashboard-preferences',
    ],
    queryFn: ({ signal }) =>
      readApi(path(scope, 'preferences'), dashboardPreferenceSchema, signal),
    staleTime: 60_000,
    retry: false,
  });
export const savePreferences = (
  scope: CollaborationContext,
  input: DashboardPreferenceInput,
) =>
  authenticatedMutation(
    path(scope, 'preferences'),
    input,
    dashboardPreferenceSchema,
    'PUT',
  );
