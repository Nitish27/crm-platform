import type { CrmErrorCode } from '@crm/contracts';
import type { Company, Contact, Prisma } from '../generated/prisma/client.js';
import type { CollaborationScope } from '../authorization/collaboration-transactions.js';
import { AuthError } from '../auth/auth-error.js';
import { SafeProblem } from '../common/safe-problem.js';
import { writeAudit } from '../audit/audit-writer.js';

export function requireRevision(
  record: { revision: number },
  revision: number,
) {
  if (record.revision !== revision)
    throw new SafeProblem<CrmErrorCode>(
      'CRM_RECORD_CONFLICT',
      409,
      'This record changed after you opened it. Close and reopen the form to see the latest version.',
    );
}
export function invalidCursor() {
  return new AuthError('INVALID_INPUT', {
    cursor: 'This page is no longer available. Start from the first page.',
  });
}
export function presentCompany(company: Company, contactCount: number | null) {
  return {
    id: company.id,
    name: company.name,
    industry: company.industry,
    website: company.website,
    revision: company.revision,
    createdAt: company.createdAt.toISOString(),
    updatedAt: company.updatedAt.toISOString(),
    contactCount,
  };
}
export function presentContact(
  contact: Contact,
  company: { id: string; name: string } | null,
) {
  return {
    id: contact.id,
    firstName: contact.firstName,
    lastName: contact.lastName,
    email: contact.email,
    phone: contact.phone,
    title: contact.title,
    revision: contact.revision,
    createdAt: contact.createdAt.toISOString(),
    updatedAt: contact.updatedAt.toISOString(),
    company,
  };
}
export function auditRecord(
  tx: Prisma.TransactionClient,
  scope: CollaborationScope,
  kind: 'company' | 'contact',
  operation: 'created' | 'updated' | 'deleted',
  id: string,
) {
  return writeAudit(tx, {
    organizationId: scope.tenant.organizationId,
    actorUserId: scope.account.userId,
    action: `${kind}.${operation}`,
    resourceId: id,
    resourceLabel: kind === 'company' ? 'Company record' : 'Contact record',
  });
}
