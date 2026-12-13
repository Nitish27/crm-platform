import type { PermissionKey } from '@crm/contracts';
import { describe, expect, it } from 'vitest';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import {
  companiesOptions,
  companyOptions,
  contactOptions,
  contactsOptions,
} from './queries';

function context(...permissions: PermissionKey[]): CollaborationContext {
  return {
    userId: 'account',
    organizationId: 'workspace',
    organizationName: 'Workspace',
    access: {
      organizationId: 'workspace',
      membershipId: 'membership',
      role: { id: 'role', key: 'VIEWER', name: 'Viewer' },
      permissions,
      assignableRoles: [],
    },
  };
}

describe('CRM read query keys', () => {
  const full = context('contacts.read', 'companies.read');

  it('isolates cached company summaries after a company grant is revoked', () => {
    const restricted = context('contacts.read');
    expect(contactsOptions(full, '').queryKey).not.toEqual(
      contactsOptions(restricted, '').queryKey,
    );
    expect(contactOptions(full, 'contact').queryKey).not.toEqual(
      contactOptions(restricted, 'contact').queryKey,
    );
  });

  it('isolates cached contact counts after a contact grant is revoked', () => {
    const restricted = context('companies.read');
    expect(companiesOptions(full, '').queryKey).not.toEqual(
      companiesOptions(restricted, '').queryKey,
    );
    expect(companyOptions(full, 'company').queryKey).not.toEqual(
      companyOptions(restricted, 'company').queryKey,
    );
  });
});
