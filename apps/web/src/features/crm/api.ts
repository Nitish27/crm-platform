import {
  companyListSchema,
  companyResultSchema,
  contactListSchema,
  contactResultSchema,
  successSchema,
  leadListSchema,
  leadResultSchema,
  leadScoreReadinessSchema,
  leadScoreResultSchema,
  type LeadInput,
  type LeadUpdate,
  type LeadConvert,
  type LeadStatus,
  type CrmAssignment,
  type CrmOwnerFilter,
  type CompanyInput,
  type CompanyUpdate,
  type ContactInput,
  type ContactUpdate,
} from '@crm/contracts';
import type { Scope } from '../collaboration/api';
import { authenticatedMutation, readApi } from '../auth/api';

export const recordPaths = {
  company: 'companies',
  contact: 'contacts',
  lead: 'leads',
  deal: 'deals',
} as const;
export type CrmKind = keyof typeof recordPaths;
type RecordPath = (typeof recordPaths)[CrmKind];

export const crmRoot = (scope: Scope, kind: RecordPath | 'pipelines') =>
  `organizations/${encodeURIComponent(scope.organizationId)}/${kind}`;
const record = (scope: Scope, kind: RecordPath, id: string) =>
  `${crmRoot(scope, kind)}/${encodeURIComponent(id)}`;
const page = (
  q: string,
  cursor?: string,
  filters?: {
    companyId?: string | undefined;
    owner?: CrmOwnerFilter | undefined;
    status?: LeadStatus | undefined;
  },
) => {
  const params = new URLSearchParams({ q, limit: '20' });
  if (cursor) params.set('cursor', cursor);
  if (filters?.companyId) params.set('companyId', filters.companyId);
  if (filters?.owner) params.set('owner', filters.owner);
  if (filters?.status) params.set('status', filters.status);
  return `?${params}`;
};
export const getCompanies = (
  scope: Scope,
  q: string,
  cursor?: string,
  owner?: CrmOwnerFilter,
  signal?: AbortSignal,
) =>
  readApi(
    `${crmRoot(scope, 'companies')}${page(q, cursor, { owner })}`,
    companyListSchema,
    signal,
  );
export const getContacts = (
  scope: Scope,
  q: string,
  cursor?: string,
  companyId?: string,
  owner?: CrmOwnerFilter,
  signal?: AbortSignal,
) =>
  readApi(
    `${crmRoot(scope, 'contacts')}${page(q, cursor, { companyId, owner })}`,
    contactListSchema,
    signal,
  );
export const getCompany = (scope: Scope, id: string, signal?: AbortSignal) =>
  readApi(record(scope, 'companies', id), companyResultSchema, signal);
export const getContact = (scope: Scope, id: string, signal?: AbortSignal) =>
  readApi(record(scope, 'contacts', id), contactResultSchema, signal);
export const createCompany = (scope: Scope, input: CompanyInput) =>
  authenticatedMutation(
    crmRoot(scope, 'companies'),
    input,
    companyResultSchema,
  );
export const createContact = (scope: Scope, input: ContactInput) =>
  authenticatedMutation(crmRoot(scope, 'contacts'), input, contactResultSchema);
export const updateCompany = (scope: Scope, id: string, input: CompanyUpdate) =>
  authenticatedMutation(
    record(scope, 'companies', id),
    input,
    companyResultSchema,
    'PATCH',
  );
export const updateContact = (scope: Scope, id: string, input: ContactUpdate) =>
  authenticatedMutation(
    record(scope, 'contacts', id),
    input,
    contactResultSchema,
    'PATCH',
  );
export const deleteRecord = (
  scope: Scope,
  kind: RecordPath,
  id: string,
  revision: number,
) =>
  authenticatedMutation(
    record(scope, kind, id),
    { revision },
    successSchema,
    'DELETE',
  );

export function getLeads(
  scope: Scope,
  q: string,
  cursor?: string,
  status?: LeadStatus,
  owner?: CrmOwnerFilter,
  signal?: AbortSignal,
) {
  return readApi(
    `${crmRoot(scope, 'leads')}${page(q, cursor, { status, owner })}`,
    leadListSchema,
    signal,
  );
}
export const getLead = (scope: Scope, id: string, signal?: AbortSignal) =>
  readApi(record(scope, 'leads', id), leadResultSchema, signal);
export const getLeadScoreReadiness = (
  scope: Scope,
  id: string,
  signal?: AbortSignal,
) =>
  readApi(
    record(scope, 'leads', id) + '/score',
    leadScoreReadinessSchema,
    signal,
  );
export const generateLeadScore = (scope: Scope, id: string, revision: number) =>
  authenticatedMutation(
    record(scope, 'leads', id) + '/score',
    { revision },
    leadScoreResultSchema,
  );
export const createLead = (scope: Scope, input: LeadInput) =>
  authenticatedMutation(crmRoot(scope, 'leads'), input, leadResultSchema);
export const updateLead = (scope: Scope, id: string, input: LeadUpdate) =>
  authenticatedMutation(
    record(scope, 'leads', id),
    input,
    leadResultSchema,
    'PATCH',
  );
export const convertLead = (scope: Scope, id: string, input: LeadConvert) =>
  authenticatedMutation(
    record(scope, 'leads', id) + '/convert',
    input,
    leadResultSchema,
  );
export const assignOwner = (
  scope: Scope,
  kind: CrmKind,
  id: string,
  input: CrmAssignment,
) =>
  authenticatedMutation(
    record(scope, recordPaths[kind], id) + '/owner',
    input,
    successSchema,
    'PATCH',
  );
