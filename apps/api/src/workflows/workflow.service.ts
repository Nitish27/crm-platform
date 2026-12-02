import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  MAX_WORKFLOWS,
  workflowDefinitionSchema,
  type WorkflowDefinition,
  type WorkflowInput,
  type WorkflowState,
  type WorkflowUpdate,
  type WorkflowView,
} from '@crm/contracts';
import {
  AuthorizationService,
  roleAuthority,
  scopedOrganization,
  type GrantedRole,
} from '../authorization/authorization.service.js';
import { CollaborationError } from '../authorization/collaboration-error.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { SafeProblem } from '../common/safe-problem.js';
import { requireRevision } from '../crm/crm-records.js';
import type { Prisma, Workflow } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import { WebhookTargets } from '../integrations/webhook-targets.js';
import {
  requirePlanFeature,
  reserveResource,
} from '../billing/entitlements.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { executionGrants, workflowAudit } from './workflow-access.js';
import { workflowRun } from './workflow-events.js';

function present(row: Workflow): WorkflowView {
  return {
    id: row.id,
    name: row.name,
    definition: workflowDefinitionSchema.parse(row.definition),
    enabled: row.enabled,
    revision: row.revision,
  };
}

function workflowConflict(message: string) {
  return new SafeProblem('CRM_RECORD_CONFLICT', 409, message);
}
const inactive = {
  enabled: false,
  activatedByMembership: null,
  activatedByUser: null,
};

async function getWorkflow(
  db: Prisma.TransactionClient,
  organizationId: string,
  id: string,
) {
  const row = await db.workflow.findUnique({
    where: { organizationId_id: { organizationId, id } },
  });
  if (!row) throw new NotFoundException();
  return row;
}

async function cancelJobs(db: Prisma.TransactionClient, workflow: Workflow) {
  await db.workflowRun.updateMany({
    where: {
      organizationId: workflow.organizationId,
      workflowId: workflow.id,
      status: { in: ['QUEUED', 'AWAITING_APPROVAL'] },
    },
    data: { status: 'CANCELLED', finishedAt: new Date() },
  });
}

async function requireInputs(
  db: Prisma.TransactionClient,
  organizationId: string,
  definition: WorkflowDefinition,
  targets: WebhookTargets,
) {
  const { trigger, actions } = definition;
  if (actions.some((action) => action.kind === 'SEND_WEBHOOK'))
    await requirePlanFeature(db, organizationId, 'workflowWebhooks');
  if (
    actions.some(
      (action) =>
        action.kind === 'SEND_WEBHOOK' &&
        !targets.get(organizationId, action.targetKey),
    )
  )
    throw new NotFoundException(
      'The configured webhook destination is unavailable.',
    );
  const assignment = actions.find((action) => action.kind === 'ASSIGN_LEAD');
  if (
    assignment &&
    !(await db.organizationMembership.findUnique({
      where: {
        organizationId_id: { organizationId, id: assignment.membershipId },
      },
      select: { id: true },
    }))
  )
    throw new NotFoundException();
  if (
    trigger.kind === 'SCHEDULED' &&
    !(await db.lead.findUnique({
      where: { organizationId_id: { organizationId, id: trigger.leadId } },
      select: { id: true },
    }))
  )
    throw new NotFoundException();
}

@Injectable()
export class WorkflowService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
    @Inject(WebhookTargets) private readonly targets: WebhookTargets,
  ) {}

  async list(context: TenantContext) {
    await this.authorization.require(context, 'workflows.read');
    const rows = await this.database.client.workflow.findMany({
      where: {
        organizationId: context.organizationId,
        organization: scopedOrganization(context, 'workflows.read'),
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: MAX_WORKFLOWS,
    });
    return { workflows: rows.map(present) };
  }

  async detail(context: TenantContext, id: string) {
    await this.authorization.require(context, 'workflows.read');
    const row = await this.database.client.workflow.findFirst({
      where: {
        organizationId: context.organizationId,
        organization: scopedOrganization(context, 'workflows.read'),
        id,
      },
    });
    if (!row) throw new NotFoundException();
    return { workflow: present(row) };
  }

  create(scope: CollaborationScope, input: WorkflowInput) {
    return this.transactions.run(
      scope,
      'workflows.manage',
      async (db, actor) => {
        const { organizationId } = scope.tenant;
        this.requireExecutionGrants(actor, input.definition);
        await requireInputs(db, organizationId, input.definition, this.targets);
        await reserveResource(db, organizationId, 'workflows');
        const row = await db.workflow.create({
          data: {
            organizationId,
            name: input.name,
            definition: input.definition,
            trigger: input.definition.trigger.kind,
          },
        });
        await workflowAudit(db, scope.tenant, 'workflow.created', row.id);
        return { workflow: present(row) };
      },
    );
  }

  update(scope: CollaborationScope, id: string, input: WorkflowUpdate) {
    return this.transactions.run(
      scope,
      'workflows.manage',
      async (db, actor) => {
        const { organizationId } = scope.tenant;
        const current = await getWorkflow(db, organizationId, id);
        requireRevision(current, input.revision);
        this.requireExecutionGrants(actor, input.definition);
        await requireInputs(db, organizationId, input.definition, this.targets);
        const row = await db.workflow.update({
          where: { organizationId_id: { organizationId, id } },
          data: {
            ...inactive,
            name: input.name,
            definition: input.definition,
            trigger: input.definition.trigger.kind,
            revision: { increment: 1 },
          },
        });
        await cancelJobs(db, row);
        await workflowAudit(db, scope.tenant, 'workflow.updated', id);
        return { workflow: present(row) };
      },
    );
  }

  changeState(scope: CollaborationScope, id: string, input: WorkflowState) {
    return this.transactions.run(
      scope,
      'workflows.manage',
      async (db, actor) => {
        const { organizationId, userId, membershipId } = scope.tenant;
        const current = await getWorkflow(db, organizationId, id);
        requireRevision(current, input.revision);
        if (current.enabled === input.enabled)
          return { workflow: present(current) };
        const definition = workflowDefinitionSchema.parse(current.definition);
        const { trigger } = definition;
        if (input.enabled) {
          this.requireExecutionGrants(actor, definition);
          await requireInputs(db, organizationId, definition, this.targets);
          if (
            trigger.kind === 'SCHEDULED' &&
            new Date(trigger.at) <= new Date()
          )
            throw workflowConflict(
              'Edit this workflow to choose a future scheduled time.',
            );
        }
        const row = await db.workflow.update({
          where: { organizationId_id: { organizationId, id } },
          data: {
            ...(input.enabled
              ? {
                  enabled: true,
                  activatedByMembership: membershipId,
                  activatedByUser: userId,
                }
              : inactive),
            revision: { increment: 1 },
          },
        });
        if (input.enabled && trigger.kind === 'SCHEDULED') {
          await db.workflowRun.create({
            data: workflowRun(
              row,
              'lead',
              trigger.leadId,
              `scheduled:${row.revision}`,
              new Date(trigger.at),
              definition,
            ),
          });
        }
        if (!input.enabled) await cancelJobs(db, row);
        await workflowAudit(
          db,
          scope.tenant,
          input.enabled ? 'workflow.enabled' : 'workflow.paused',
          id,
        );
        return { workflow: present(row) };
      },
    );
  }

  command(
    scope: CollaborationScope,
    workflowId: string,
    id: string,
    command: 'approve' | 'retry',
  ) {
    return this.transactions.run(scope, 'workflows.manage', async (db) => {
      const { organizationId } = scope.tenant;
      const current = await getWorkflow(db, organizationId, workflowId);
      const where = { id, organizationId, workflowId };
      const run = await db.workflowRun.findFirst({ where });
      if (!run) throw new NotFoundException();
      const expected = command === 'approve' ? 'AWAITING_APPROVAL' : 'FAILED';
      if (
        !current.enabled ||
        run.workflowRevision !== current.revision ||
        run.status !== expected
      )
        throw workflowConflict(
          'This workflow run is no longer available for that action.',
        );
      const now = new Date();
      await db.workflowRun.update({
        where,
        data: {
          availableAt: now,
          finishedAt: null,
          error: null,
          status: 'QUEUED',
          ...(command === 'approve' ? { approvedAt: now } : { attempts: 0 }),
        },
      });
      await workflowAudit(
        db,
        scope.tenant,
        command === 'approve' ? 'workflow.approved' : 'workflow.retried',
        id,
      );
      return { ok: true as const };
    });
  }

  private requireExecutionGrants(
    actor: { role: GrantedRole },
    definition: WorkflowDefinition,
  ) {
    const { permissions } = roleAuthority(actor.role);
    if (
      !executionGrants(definition).every((grant) => permissions.includes(grant))
    )
      throw new CollaborationError('FORBIDDEN');
  }
}
