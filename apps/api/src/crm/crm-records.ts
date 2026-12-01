import type { AuditAction, CrmErrorCode } from '@crm/contracts';
import type { Company, Contact, Prisma } from '../generated/prisma/client.js';
import type { CollaborationScope } from '../authorization/collaboration-transactions.js';
import { AuthError } from '../auth/auth-error.js';
import { SafeProblem } from '../common/safe-problem.js';
import { writeAudit } from '../audit/audit-writer.js';
import type { OwnerView } from './record-owners.js';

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
export function presentCompany(
  company: Company,
  contactCount: number | null,
  owner: OwnerView | null,
) {
  return {
    id: company.id,
    name: company.name,
    industry: company.industry,
    website: company.website,
    revision: company.revision,
    createdAt: company.createdAt.toISOString(),
    updatedAt: company.updatedAt.toISOString(),
    contactCount,
    owner,
  };
}
export function presentContact(
  contact: Contact,
  company: { id: string; name: string } | null,
  owner: OwnerView | null,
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
    owner,
  };
}
const recordLabels = {
  lead: 'Lead record',
  deal: 'Deal record',
  pipeline: 'Sales pipeline',
  activity: 'CRM activity',
  directory: 'CRM directory',
  contact: 'Contact record',
  company: 'Company record',
};
type RecordAction = Extract<
  AuditAction,
  `${keyof typeof recordLabels}.${string}`
>;

export function auditRecord(
  tx: Prisma.TransactionClient,
  scope: CollaborationScope,
  action: RecordAction,
  id: string,
) {
  const kind = action.split('.')[0] as keyof typeof recordLabels;
  return writeAudit(tx, {
    organizationId: scope.tenant.organizationId,
    actorUserId: scope.account.userId,
    action,
    resourceId: id,
    resourceLabel: recordLabels[kind],
  });
}
