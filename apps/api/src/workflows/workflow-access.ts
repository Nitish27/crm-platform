import {
  type PermissionKey,
  type WorkflowDefinition,
  type WorkflowTrigger,
} from '@crm/contracts';
import { writeAudit } from '../audit/audit-writer.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';

export const WORKFLOW_EDITOR_GRANTS = [
  'workflows.read',
  'workflows.manage',
] as const;
export const WORKFLOW_TRIGGER_GRANTS = {
  LEAD_CREATED: ['leads.read'],
  LEAD_STATUS_CHANGED: ['leads.read'],
  DEAL_MOVED: ['deals.read', 'pipelines.read'],
  SCHEDULED: ['leads.read'],
} as const satisfies Record<WorkflowTrigger['kind'], readonly PermissionKey[]>;
export const WORKFLOW_ACTION_GRANTS = {
  CREATE_TASK: ['activities.read', 'activities.write', 'crm.assign'],
  ASSIGN_LEAD: ['leads.update', 'crm.assign', 'members.read'],
  SEND_WEBHOOK: ['webhooks.use'],
} as const satisfies Record<
  WorkflowDefinition['actions'][number]['kind'],
  readonly PermissionKey[]
>;

export function executionGrants(
  definition: WorkflowDefinition,
): PermissionKey[] {
  return [
    ...new Set([
      ...WORKFLOW_EDITOR_GRANTS,
      ...WORKFLOW_TRIGGER_GRANTS[definition.trigger.kind],
      ...definition.actions.flatMap(({ kind }) => WORKFLOW_ACTION_GRANTS[kind]),
    ]),
  ];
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
