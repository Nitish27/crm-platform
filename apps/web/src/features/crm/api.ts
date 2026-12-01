import {
  companyListSchema,
  companyResultSchema,
  contactListSchema,
  contactResultSchema,
  successSchema,
  type CompanyInput,
  type CompanyUpdate,
  type ContactInput,
  type ContactUpdate,
} from '@crm/contracts';
import type { Scope } from '../collaboration/api';
import { authenticatedMutation, readApi } from '../auth/api';

const root = (scope: Scope, kind: 'companies' | 'contacts') =>
  `organizations/${encodeURIComponent(scope.organizationId)}/${kind}`;
const record = (scope: Scope, kind: 'companies' | 'contacts', id: string) =>
  `${root(scope, kind)}/${encodeURIComponent(id)}`;
const page = (q: string, cursor?: string, companyId?: string) => {
  const params = new URLSearchParams({ q, limit: '20' });
  if (cursor) params.set('cursor', cursor);
  if (companyId) params.set('companyId', companyId);
  return `?${params}`;
};
export const getCompanies = (
  scope: Scope,
  q: string,
  cursor?: string,
  signal?: AbortSignal,
) =>
  readApi(
    `${root(scope, 'companies')}${page(q, cursor)}`,
    companyListSchema,
    signal,
  );
export const getContacts = (
  scope: Scope,
  q: string,
  cursor?: string,
  companyId?: string,
  signal?: AbortSignal,
) =>
  readApi(
    `${root(scope, 'contacts')}${page(q, cursor, companyId)}`,
    contactListSchema,
    signal,
  );
export const getCompany = (scope: Scope, id: string, signal?: AbortSignal) =>
  readApi(record(scope, 'companies', id), companyResultSchema, signal);
export const getContact = (scope: Scope, id: string, signal?: AbortSignal) =>
  readApi(record(scope, 'contacts', id), contactResultSchema, signal);
export const createCompany = (scope: Scope, input: CompanyInput) =>
  authenticatedMutation(root(scope, 'companies'), input, companyResultSchema);
export const createContact = (scope: Scope, input: ContactInput) =>
  authenticatedMutation(root(scope, 'contacts'), input, contactResultSchema);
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
  kind: 'companies' | 'contacts',
  id: string,
  revision: number,
) =>
  authenticatedMutation(
    record(scope, kind, id),
    { revision },
    successSchema,
    'DELETE',
  );
