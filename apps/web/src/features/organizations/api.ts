import {
  organizationCreatedSchema,
  organizationDirectorySchema,
  organizationSelectedSchema,
  organizationViewSchema,
  type OrganizationCreation,
} from '@crm/contracts';
import { authenticatedMutation, readApi } from '../auth/api';

export const getOrganizations = (
  q = '',
  cursor?: string,
  signal?: AbortSignal,
) => {
  const params = new URLSearchParams({ q, limit: '20' });
  if (cursor) params.set('cursor', cursor);
  return readApi(
    `organizations?${params}`,
    organizationDirectorySchema,
    signal,
  );
};
export const createOrganization = (input: OrganizationCreation) =>
  authenticatedMutation('organizations', input, organizationCreatedSchema);
export const selectOrganization = (organizationId: string) =>
  authenticatedMutation(
    'organizations/active',
    { organizationId },
    organizationSelectedSchema,
    'PUT',
  );
export const getOrganization = (organizationId: string, signal?: AbortSignal) =>
  readApi(
    `organizations/${encodeURIComponent(organizationId)}`,
    organizationViewSchema,
    signal,
  );
