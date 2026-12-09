import { createHmac } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { workflowDefinitionSchema } from '@crm/contracts';
import {
  roleAuthority,
  verifiedWorkspaceMember,
} from '../authorization/authorization.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import { hasPlanFeature } from '../billing/entitlements.js';
import { executionGrants } from '../workflows/workflow-access.js';
import {
  webhooksWorkspace,
  workspaceCanRun,
} from '../organizations/workspace-state.js';
import { deliverWebhook } from './webhook-http.js';
import { WebhookTargets } from './webhook-targets.js';

const MAX_ATTEMPTS = 5;
const allowedWorkspace = {
  run: { workflow: { organization: webhooksWorkspace } },
};
const payloadScope = { run: true } satisfies Prisma.WebhookDeliveryInclude;
type Job = Prisma.WebhookDeliveryGetPayload<{ include: typeof payloadScope }>;

@Injectable()
export class WebhookWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WebhookWorker.name);
  private timer?: ReturnType<typeof setInterval>;
  private running: Promise<void> | undefined;
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(WebhookTargets) private readonly targets: WebhookTargets,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.flush(), 2000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }
  async flush() {
    if (this.running) return this.running;
    this.running = this.process()
      .catch(() => this.logger.warn('Webhook queue is temporarily unavailable'))
      .finally(() => {
        this.running = undefined;
      });
    return this.running;
  }
  private async process() {
    const now = new Date();
    const jobs = await this.database.client.webhookDelivery.findMany({
      where: {
        ...allowedWorkspace,
        status: 'QUEUED',
        availableAt: { lte: now },
      },
      orderBy: [{ availableAt: 'asc' }, { id: 'asc' }],
      take: 10,
      include: payloadScope,
    });
    for (const job of jobs) await this.send(job, now);
  }
  private async send(job: Job, now: Date) {
    const db = this.database.client;
    const where = {
      ...allowedWorkspace,
      id: job.id,
      organizationId: job.organizationId,
      status: 'QUEUED',
      attempts: job.attempts,
      availableAt: { lte: now },
    };
    if (job.attempts >= MAX_ATTEMPTS) {
      await db.webhookDelivery.updateMany({
        where,
        data: { status: 'FAILED' },
      });
      return;
    }
    const claim = await db.webhookDelivery.updateMany({
      where,
      data: {
        attempts: { increment: 1 },
        availableAt: new Date(Date.now() + 45_000),
      },
    });
    if (!claim.count) return;
    const attempt = job.attempts + 1;
    const leased = {
      id: job.id,
      organizationId: job.organizationId,
      status: 'QUEUED',
      attempts: attempt,
    };
    let status: string;
    try {
      const result = await this.deliver(job);
      if (
        result === 'HELD' ||
        (result === null &&
          !(await workspaceCanRun(db, job.organizationId, webhooksWorkspace)))
      ) {
        await db.webhookDelivery.updateMany({
          where: leased,
          data: { attempts: job.attempts, availableAt: job.availableAt },
        });
        return;
      }
      status =
        result === null
          ? 'CANCELLED'
          : result
            ? 'DELIVERED'
            : attempt >= MAX_ATTEMPTS
              ? 'FAILED'
              : 'QUEUED';
    } catch {
      status = attempt >= MAX_ATTEMPTS ? 'FAILED' : 'QUEUED';
    }
    await db.webhookDelivery.updateMany({
      where: leased,
      data: {
        status,
        availableAt: new Date(
          Date.now() + Math.min(60_000, 5_000 * 2 ** (attempt - 1)),
        ),
      },
    });
  }
  private async deliver(job: Job) {
    const db = this.database.client;
    const { organizationId } = job;
    if (!(await workspaceCanRun(db, organizationId, webhooksWorkspace)))
      return 'HELD' as const;
    if (!(await hasPlanFeature(db, organizationId, 'workflowWebhooks')))
      return null;
    const target = this.targets.get(organizationId, job.targetKey);
    if (!target || target.hash !== job.targetHash) return null;
    const workflow = await db.workflow.findUnique({
      where: { organizationId_id: { organizationId, id: job.run.workflowId } },
    });
    if (
      !workflow?.enabled ||
      workflow.revision !== job.run.workflowRevision ||
      !workflow.activatedByUser ||
      !workflow.activatedByMembership
    )
      return null;
    const actor = await verifiedWorkspaceMember(db, {
      organizationId,
      userId: workflow.activatedByUser,
      membershipId: workflow.activatedByMembership,
    });
    const definition = workflowDefinitionSchema.safeParse(workflow.definition);
    if (!actor || !definition.success) return null;
    const grants = roleAuthority(actor.role).permissions;
    if (
      !executionGrants(definition.data).every((grant) => grants.includes(grant))
    )
      return null;
    const recordWhere = {
      organizationId_id: { organizationId, id: job.run.recordId },
    };
    const record =
      job.run.recordKind === 'lead'
        ? await db.lead.findUnique({ where: recordWhere, select: { id: true } })
        : await db.deal.findUnique({
            where: recordWhere,
            select: { id: true },
          });
    if (!record) return null;
    const body = JSON.stringify({
      event: 'workflow.completed',
      deliveryId: job.id,
      workspaceId: organizationId,
      workflowId: workflow.id,
      runId: job.runId,
      recordKind: job.run.recordKind,
      recordId: job.run.recordId,
      queuedAt: job.createdAt.toISOString(),
    });
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = createHmac('sha256', Buffer.from(target.secret, 'hex'))
      .update(timestamp + '.' + body)
      .digest('hex');
    if (!(await workspaceCanRun(db, organizationId, webhooksWorkspace)))
      return 'HELD' as const;
    return deliverWebhook(target, body, {
      'X-CRM-Delivery': job.id,
      'X-CRM-Timestamp': timestamp,
      'X-CRM-Signature': 'sha256=' + signature,
    });
  }
}
