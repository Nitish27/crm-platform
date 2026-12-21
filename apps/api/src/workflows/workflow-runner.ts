import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { workflowDefinitionSchema, type WorkflowRunView } from '@crm/contracts';
import { lockAccount } from '../auth/auth-transactions.js';
import { activityParentPermissions } from '../activities/activity-scope.js';
import {
  roleAuthority,
  verifiedWorkspaceMember,
  roleGrantsInclude,
} from '../authorization/authorization.service.js';
import {
  openWorkspace,
  workspaceCanRun,
} from '../organizations/workspace-state.js';
import { lockOrganization } from '../authorization/collaboration-transactions.js';
import type { Prisma, WorkflowRun } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import { WebhookTargets } from '../integrations/webhook-targets.js';
import { hasPlanFeature } from '../billing/entitlements.js';
import { executionGrants, workflowAudit } from './workflow-access.js';

const RETRY_DELAYS_MS = [5_000, 30_000] as const;
type RunError = NonNullable<WorkflowRunView['error']>;
type Candidate = Prisma.WorkflowRunGetPayload<{ include: { workflow: true } }>;
const identity = ({ id, organizationId, workflowId }: WorkflowRun) => ({
  id,
  organizationId,
  workflowId,
});

@Injectable()
export class WorkflowRunner implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkflowRunner.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private processing: Promise<void> | undefined;
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(WebhookTargets) private readonly targets: WebhookTargets,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.flush(), 1000);
    this.timer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.processing;
  }

  async flush() {
    if (this.processing) return this.processing;
    this.processing = this.process().catch(() => {
      this.logger.warn('Workflow queue is temporarily unavailable');
    });
    try {
      await this.processing;
    } finally {
      this.processing = undefined;
    }
  }

  private async process() {
    const jobs = await this.database.client.workflowRun.findMany({
      where: {
        status: 'QUEUED',
        availableAt: { lte: new Date() },
        workflow: { organization: openWorkspace },
      },
      orderBy: [{ availableAt: 'asc' }, { id: 'asc' }],
      include: { workflow: true },
      take: 10,
    });
    for (const job of jobs) {
      try {
        await this.execute(job);
      } catch {
        await this.retryLater(job);
      }
    }
  }

  private execute(candidate: Candidate) {
    return this.database.client.$transaction(async (db) => {
      const userId = candidate.workflow.activatedByUser;
      if (userId) await lockAccount(db, userId);
      await lockOrganization(db, candidate.organizationId);
      if (!(await workspaceCanRun(db, candidate.organizationId, openWorkspace)))
        return;
      const job = await db.workflowRun.findFirst({
        where: {
          ...identity(candidate),
          status: 'QUEUED',
          availableAt: { lte: new Date() },
        },
        include: { workflow: true },
      });
      if (!job) return;
      const { workflow, organizationId, recordId } = job;
      const parsed = workflowDefinitionSchema.safeParse(workflow.definition);
      if (!workflow.enabled || job.workflowRevision !== workflow.revision)
        return this.finish(db, job, 'CANCELLED');
      if (userId !== workflow.activatedByUser) return;
      const membershipId = workflow.activatedByMembership;
      if (!userId || !membershipId || !parsed.success)
        return this.finish(db, job, 'FAILED', 'ACCESS_CHANGED');
      const definition = parsed.data;
      const context = { userId, membershipId, organizationId };
      const actor = await verifiedWorkspaceMember(db, context);
      const permissions = actor ? roleAuthority(actor.role).permissions : [];
      if (
        !executionGrants(definition).every((grant) =>
          permissions.includes(grant),
        )
      )
        return this.finish(db, job, 'FAILED', 'ACCESS_CHANGED');

      const where = { organizationId_id: { organizationId, id: recordId } };
      const lead =
        definition.trigger.kind === 'DEAL_MOVED'
          ? null
          : await db.lead.findUnique({
              where,
              select: { status: true, ownerMembershipId: true },
            });
      const deal =
        definition.trigger.kind === 'DEAL_MOVED'
          ? await db.deal.findUnique({
              where,
              select: { ownerMembershipId: true },
            })
          : null;
      const record = lead ?? deal;
      if (!record || lead?.status === 'CONVERTED')
        return this.finish(db, job, 'FAILED', 'RECORD_UNAVAILABLE');
      if (
        definition.trigger.kind === 'SCHEDULED' &&
        definition.trigger.status &&
        lead?.status !== definition.trigger.status
      )
        return this.finish(db, job, 'SKIPPED', 'CONDITION_UNMET');
      const assignment = definition.actions.find(
        (action) => action.kind === 'ASSIGN_LEAD',
      );
      if (
        assignment &&
        !(await db.organizationMembership.findUnique({
          where: {
            organizationId_id: { organizationId, id: assignment.membershipId },
          },
          select: { id: true },
        }))
      )
        return this.finish(db, job, 'FAILED', 'ASSIGNEE_UNAVAILABLE');
      const destinations = new Map(
        definition.actions
          .filter((action) => action.kind === 'SEND_WEBHOOK')
          .map(({ targetKey }) => [
            targetKey,
            this.targets.get(organizationId, targetKey),
          ]),
      );
      if (
        destinations.size &&
        !(await hasPlanFeature(db, organizationId, 'workflowWebhooks'))
      )
        return this.finish(db, job, 'SKIPPED', 'PLAN_REQUIRED');
      if ([...destinations.values()].some((target) => !target))
        return this.finish(db, job, 'FAILED', 'WEBHOOK_UNAVAILABLE');
      if (definition.requireApproval && !job.approvedAt) {
        await db.workflowRun.update({
          where: identity(job),
          data: { status: 'AWAITING_APPROVAL' },
        });
        return;
      }

      let owner = record.ownerMembershipId;
      for (const action of definition.actions) {
        if (action.kind === 'SEND_WEBHOOK') {
          const target = destinations.get(action.targetKey)!;
          await db.webhookDelivery.create({
            data: {
              organizationId,
              runId: job.id,
              targetKey: action.targetKey,
              targetHash: target.hash,
            },
          });
          continue;
        }
        if (action.kind === 'ASSIGN_LEAD') {
          if (action.membershipId !== owner) {
            owner = action.membershipId;
            await db.lead.update({
              where,
              data: { ownerMembershipId: owner, revision: { increment: 1 } },
            });
            await workflowAudit(db, context, 'lead.assigned', recordId);
          }
          continue;
        }
        const assignee = await this.taskAssignee(
          db,
          organizationId,
          owner,
          Boolean(lead),
        );
        const dueDate = new Date(
          new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z',
        );
        dueDate.setUTCDate(dueDate.getUTCDate() + action.dueInDays);
        const activity = await db.recordActivity.create({
          data: {
            organizationId,
            ...(lead ? { leadId: recordId } : { dealId: recordId }),
            kind: 'TASK',
            source: 'AUTOMATION',
            title: action.title,
            assigneeMembershipId: assignee,
            dueDate,
          },
          select: { id: true },
        });
        await workflowAudit(db, context, 'activity.created', activity.id);
      }
      await this.finish(db, job, 'SUCCEEDED');
    });
  }

  private async taskAssignee(
    db: Prisma.TransactionClient,
    organizationId: string,
    id: string | null,
    lead: boolean,
  ) {
    if (!id) return null;
    const member = await db.organizationMembership.findUnique({
      where: { organizationId_id: { organizationId, id } },
      include: { role: { include: roleGrantsInclude } },
    });
    if (!member) return null;
    const grants = roleAuthority(member.role).permissions;
    const required = [
      'activities.read',
      'activities.write',
      ...activityParentPermissions(lead ? 'lead' : 'deal'),
    ] as const;
    return required.every((grant) => grants.includes(grant)) ? id : null;
  }

  private finish(
    db: Prisma.TransactionClient,
    job: WorkflowRun,
    status: 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'SKIPPED',
    error?: RunError,
  ) {
    return db.workflowRun.update({
      where: identity(job),
      data: {
        status,
        error: error ?? null,
        finishedAt: new Date(),
        ...(status === 'CANCELLED' ? {} : { attempts: { increment: 1 } }),
      },
    });
  }

  private retryLater(job: Candidate) {
    return this.database.client.$transaction(async (db) => {
      if (job.workflow.activatedByUser)
        await lockAccount(db, job.workflow.activatedByUser);
      await lockOrganization(db, job.organizationId);
      const delay = RETRY_DELAYS_MS[job.attempts];
      const now = new Date();
      await db.workflowRun.updateMany({
        where: {
          ...identity(job),
          status: 'QUEUED',
          attempts: job.attempts,
          availableAt: job.availableAt,
          workflow: {
            revision: job.workflowRevision,
            enabled: true,
            organization: openWorkspace,
          },
        },
        data: {
          attempts: { increment: 1 },
          ...(delay
            ? { availableAt: new Date(now.getTime() + delay) }
            : { status: 'FAILED', error: 'RETRY_LIMIT', finishedAt: now }),
        },
      });
    });
  }
}
