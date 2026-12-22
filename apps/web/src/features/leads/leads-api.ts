import {
  leadCountsSchema,
  leadHistorySchema,
  leadListSchema,
  leadMatchesSchema,
  leadSettingsSchema,
  leadStatusBatchResultSchema,
  type CrmOwnerFilter,
  type LeadListView,
  type LeadQueue,
  type LeadSettingsUpdate,
  type LeadSort,
  type LeadStatus,
  type LeadStatusBatch,
} from '@crm/contracts';
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { authenticatedMutation, readApi } from '../auth/api';
import type { Scope } from '../collaboration/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmRoot } from '../crm/api';
import { crmReadKey } from '../crm/queries';

/** Lead rows show the last touch and next task only with `activities.read`. */
const key = (scope: CollaborationContext) =>
  [
    ...crmReadKey(scope),
    'leads',
    scope.access.membershipId,
    scope.access.permissions.includes('activities.read'),
  ] as const;

const settingsPath = (scope: Scope) =>
  `organizations/${encodeURIComponent(scope.organizationId)}/lead-settings`;

const params = (values: Record<string, string | undefined>) => {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(values))
    if (value) search.set(name, value);
  return search.toString();
};

export type LeadInboxParams = {
  q: string;
  view: LeadListView;
  sort: LeadSort;
  queue?: LeadQueue | undefined;
  owner?: CrmOwnerFilter | undefined;
  status?: LeadStatus | undefined;
};

/** The inbox, twenty leads at a time. */
export const leadInboxOptions = (
  scope: CollaborationContext,
  { q, view, sort, queue, owner, status }: LeadInboxParams,
) =>
  infiniteQueryOptions({
    queryKey: [
      ...key(scope),
      'inbox',
      q,
      view,
      sort,
      queue ?? null,
      owner ?? null,
      status ?? null,
    ],
    queryFn: ({ signal, pageParam }) =>
      readApi(
        `${crmRoot(scope, 'leads')}?${params({
          q,
          view,
          sort,
          queue,
          owner,
          status,
          limit: '20',
          cursor: pageParam ?? undefined,
        })}`,
        leadListSchema,
        signal,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    retry: false,
  });

export type LeadCountsParams = {
  q: string;
  view: LeadListView;
  owner?: CrmOwnerFilter | undefined;
  status?: LeadStatus | undefined;
};

/** How many leads each view, chip and status holds. */
export const leadCountsOptions = (
  scope: CollaborationContext,
  { q, view, owner, status }: LeadCountsParams,
) =>
  queryOptions({
    queryKey: [...key(scope), 'counts', q, view, owner ?? null, status ?? null],
    queryFn: ({ signal }) =>
      readApi(
        `${crmRoot(scope, 'leads')}/counts?${params({ q, view, owner, status })}`,
        leadCountsSchema,
        signal,
      ),
    retry: false,
  });

export type LeadMatchInput = {
  email?: string | undefined;
  phone?: string | undefined;
  firstName?: string | undefined;
  lastName?: string | undefined;
  companyName?: string | undefined;
  excludeLeadId?: string | undefined;
};

/** Open leads and contacts that look like the one being entered. */
export const leadMatchesOptions = (
  scope: CollaborationContext,
  input: LeadMatchInput,
  enabled: boolean,
) =>
  queryOptions({
    queryKey: [
      ...key(scope),
      'matches',
      input.email ?? '',
      input.phone ?? '',
      input.firstName ?? '',
      input.lastName ?? '',
      input.companyName ?? '',
      input.excludeLeadId ?? null,
    ],
    queryFn: ({ signal }) =>
      readApi(
        `${crmRoot(scope, 'leads')}/matches?${params({ ...input })}`,
        leadMatchesSchema,
        signal,
      ),
    enabled,
    retry: false,
  });

export const leadHistoryOptions = (scope: CollaborationContext, id: string) =>
  queryOptions({
    queryKey: [...key(scope), 'history', id],
    queryFn: ({ signal }) =>
      readApi(
        `${crmRoot(scope, 'leads')}/${encodeURIComponent(id)}/history`,
        leadHistorySchema,
        signal,
      ),
    retry: false,
  });

export const leadSettingsOptions = (scope: CollaborationContext) =>
  queryOptions({
    queryKey: [...key(scope), 'settings'],
    queryFn: ({ signal }) =>
      readApi(settingsPath(scope), leadSettingsSchema, signal),
    retry: false,
  });

/** Moves up to 50 leads at once, all or none. */
export const changeLeadStatuses = (scope: Scope, input: LeadStatusBatch) =>
  authenticatedMutation(
    `${crmRoot(scope, 'leads')}/status`,
    input,
    leadStatusBatchResultSchema,
  );

export const saveLeadSettings = (scope: Scope, input: LeadSettingsUpdate) =>
  authenticatedMutation(settingsPath(scope), input, leadSettingsSchema, 'PUT');
