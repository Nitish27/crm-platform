import { type PermissionKey, type WorkflowDefinition } from '@crm/contracts';
import { writeAudit } from '../audit/audit-writer.js';
import { roleGrantsInclude } from '../authorization/authorization.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';

export function executionGrants(
  definition: WorkflowDefinition,
): PermissionKey[] {
  const grants: PermissionKey[] = ['workflows.read', 'workflows.manage'];
  if (definition.trigger.kind === 'DEAL_MOVED')
    grants.push('deals.read', 'pipelines.read');
  else grants.push('leads.read');
  if (definition.actions.some(({ kind }) => kind === 'CREATE_TASK'))
    grants.push('activities.read', 'activities.write', 'crm.assign');
  if (definition.actions.some(({ kind }) => kind === 'ASSIGN_LEAD'))
    grants.push('leads.update', 'crm.assign', 'members.read');
  return [...new Set(grants)];
}

export async function workflowOwner(
  db: Prisma.TransactionClient,
  context: TenantContext,
) {
  return db.organizationMembership.findFirst({
    where: {
      id: context.membershipId,
      organizationId: context.organizationId,
      userId: context.userId,
      user: { emailVerifiedAt: { not: null } },
    },
    include: { role: { include: roleGrantsInclude } },
  });
}

export function workflowAudit(
  db: Prisma.TransactionClient,
  context: TenantContext,
  action:
    | 'workflow.created'
    | 'workflow.updated'
    | 'workflow.enabled'
    | 'workflow.paused'
    | 'workflow.approved'
    | 'workflow.retried'
    | 'lead.assigned'
    | 'activity.created',
  resourceId: string,
) {
  const resourceLabel =
    action === 'lead.assigned'
      ? 'Lead record'
      : action === 'activity.created'
        ? 'CRM activity'
        : 'Workflow';
  return writeAudit(db, {
    organizationId: context.organizationId,
    actorUserId: context.userId,
    action,
    resourceId,
    resourceLabel,
  });
}
