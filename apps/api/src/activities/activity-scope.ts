import { NotFoundException } from '@nestjs/common';
import type { ActivityRecord, PermissionKey } from '@crm/contracts';
import { scopedOrganization } from '../authorization/authorization.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';

const parentKeys = {
  lead: 'leadId',
  contact: 'contactId',
  company: 'companyId',
  deal: 'dealId',
} as const;
const parentGrant = {
  lead: 'leads.read',
  contact: 'contacts.read',
  company: 'companies.read',
  deal: 'deals.read',
} satisfies Record<ActivityRecord['kind'], PermissionKey>;

export function activityParentPermissions(
  kind: ActivityRecord['kind'],
): PermissionKey[] {
  return kind === 'deal'
    ? [parentGrant.deal, 'pipelines.read']
    : [parentGrant[kind]];
}

export function parentKey(record: ActivityRecord) {
  return { [parentKeys[record.kind]]: record.id };
}

function parentOrganization(
  context: TenantContext,
  kind: ActivityRecord['kind'],
): Prisma.OrganizationWhereInput {
  return {
    AND: activityParentPermissions(kind).map((permission) =>
      scopedOrganization(context, permission),
    ),
  };
}

export function activityScope(
  context: TenantContext,
): Prisma.RecordActivityWhereInput {
  return {
    organizationId: context.organizationId,
    organization: scopedOrganization(context, 'activities.read'),
    OR: [
      { lead: { organization: parentOrganization(context, 'lead') } },
      { contact: { organization: parentOrganization(context, 'contact') } },
      { company: { organization: parentOrganization(context, 'company') } },
      { deal: { organization: parentOrganization(context, 'deal') } },
    ],
  };
}

export async function requireActivityParent(
  db: Prisma.TransactionClient,
  context: TenantContext,
  record: ActivityRecord,
) {
  const where = {
    id: record.id,
    organizationId: context.organizationId,
    organization: parentOrganization(context, record.kind),
  };
  const select = { id: true, revision: true } as const;
  const row = await (record.kind === 'lead'
    ? db.lead.findFirst({ where, select })
    : record.kind === 'contact'
      ? db.contact.findFirst({ where, select })
      : record.kind === 'company'
        ? db.company.findFirst({ where, select })
        : db.deal.findFirst({ where, select }));
  if (!row) throw new NotFoundException();
  return row;
}
