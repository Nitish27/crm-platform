import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { CrmOwnerFilter, LeadStatus } from '@crm/contracts';
import type { Scope } from '../collaboration/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { AuthApiError } from '../auth/api';
import {
  getCompanies,
  getCompany,
  getContact,
  getContacts,
  getLead,
  getLeadScoreReadiness,
  getLeads,
} from './api';

const tenant = (scope: Scope) =>
  ['tenant', scope.userId, scope.organizationId] as const;
const key = (scope: Scope) => [...tenant(scope), 'crm'] as const;
export const crmReadKey = (scope: CollaborationContext) =>
  [
    ...key(scope),
    scope.access.permissions.includes('contacts.read'),
    scope.access.permissions.includes('companies.read'),
    scope.access.permissions.includes('members.read'),
    // Leads carry their last touch and next task only with this grant.
    scope.access.permissions.includes('activities.read'),
  ] as const;
export const companiesOptions = (
  scope: CollaborationContext,
  q: string,
  cursor?: string,
  owner?: CrmOwnerFilter,
) =>
  queryOptions({
    queryKey: [
      ...crmReadKey(scope),
      'companies',
      q,
      cursor ?? null,
      owner ?? null,
    ],
    queryFn: ({ signal }) => getCompanies(scope, q, cursor, owner, signal),
    retry: false,
  });
export const contactsOptions = (
  scope: CollaborationContext,
  q: string,
  cursor?: string,
  companyId?: string,
  owner?: CrmOwnerFilter,
) =>
  queryOptions({
    queryKey: [
      ...crmReadKey(scope),
      'contacts',
      q,
      cursor ?? null,
      companyId ?? null,
      owner ?? null,
    ],
    queryFn: ({ signal }) =>
      getContacts(scope, q, cursor, companyId, owner, signal),
    retry: false,
  });
export const companyOptions = (scope: CollaborationContext, id: string) =>
  queryOptions({
    queryKey: [...crmReadKey(scope), 'company', id],
    queryFn: ({ signal }) => getCompany(scope, id, signal),
    retry: false,
  });
export const contactOptions = (scope: CollaborationContext, id: string) =>
  queryOptions({
    queryKey: [...crmReadKey(scope), 'contact', id],
    queryFn: ({ signal }) => getContact(scope, id, signal),
    retry: false,
  });
export const leadsOptions = (
  scope: CollaborationContext,
  q: string,
  cursor?: string,
  status?: LeadStatus,
  owner?: CrmOwnerFilter,
) =>
  queryOptions({
    queryKey: [
      ...crmReadKey(scope),
      'leads',
      q,
      cursor ?? null,
      status ?? null,
      owner ?? null,
    ],
    queryFn: ({ signal }) => getLeads(scope, q, cursor, status, owner, signal),
    retry: false,
  });
export const leadOptions = (scope: CollaborationContext, id: string) =>
  queryOptions({
    queryKey: [...crmReadKey(scope), 'lead', id],
    queryFn: ({ signal }) => getLead(scope, id, signal),
    retry: false,
  });
export const leadScoreReadinessOptions = (
  scope: CollaborationContext,
  id: string,
) =>
  queryOptions({
    queryKey: [...crmReadKey(scope), 'lead-score-readiness', id],
    queryFn: ({ signal }) => getLeadScoreReadiness(scope, id, signal),
    retry: false,
  });
export async function refreshCrm(client: QueryClient, scope: Scope) {
  await Promise.all([
    client.invalidateQueries({ queryKey: key(scope) }),
    client.invalidateQueries({ queryKey: [...tenant(scope), 'audit'] }),
    client.invalidateQueries({ queryKey: [...tenant(scope), 'home'] }),
  ]);
}
export function refreshAfterConflict(
  client: QueryClient,
  scope: Scope,
  error: Error,
) {
  if (error instanceof AuthApiError && error.code === 'CRM_RECORD_CONFLICT') {
    return refreshCrm(client, scope);
  }
}
