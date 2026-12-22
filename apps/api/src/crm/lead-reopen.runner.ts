import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { Lead, Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import { lockOrganization } from '../authorization/collaboration-transactions.js';
import {
  roleAuthority,
  roleGrantsInclude,
} from '../authorization/authorization.service.js';
import {
  openWorkspace,
  workspaceCanRun,
} from '../organizations/workspace-state.js';
import { localDay } from '../activities/workspace-day.js';
import { writeAudit } from '../audit/audit-writer.js';
import { moveLeadStatus, type LeadActor } from './lead-transitions.js';

/** The third scheduled reopen asks the owner to decide instead. */
const REOPEN_LIMIT = 2;
const BATCH = 100;

/**
 * Returns disqualified leads to New on their reopen date in the workspace's
 * time zone, with a task for the owner. Checks once a minute.
 */
@Injectable()
export class LeadReopenRunner implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LeadReopenRunner.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private processing: Promise<number> | undefined;
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.flush(), 60_000);
    this.timer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.processing;
  }

  /** Handles the leads due at `now`; returns how many it handled. */
  async flush(now = new Date()): Promise<number> {
    if (this.processing) return this.processing;
    this.processing = this.process(now).catch(() => {
      this.logger.warn('Lead reopening is temporarily unavailable');
      return 0;
    });
    try {
      return await this.processing;
    } finally {
      this.processing = undefined;
    }
  }

  private async process(now: Date) {
    // No time zone is more than a day ahead of UTC.
    const horizon = new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`);
    horizon.setUTCDate(horizon.getUTCDate() + 1);
    const due = await this.database.client.lead.findMany({
      where: {
        status: 'DISQUALIFIED',
        reopenOn: { lte: horizon },
        organization: openWorkspace,
      },
      orderBy: [{ reopenOn: 'asc' }, { id: 'asc' }],
      select: { id: true, organizationId: true, reopenOn: true },
      take: BATCH,
    });
    let handled = 0;
    for (const candidate of due) {
      try {
        if (await this.reopen(candidate, now)) handled += 1;
      } catch {
        this.logger.warn('A lead could not be reopened; it will be retried');
      }
    }
    return handled;
  }

  private reopen(
    candidate: { id: string; organizationId: string; reopenOn: Date | null },
    now: Date,
  ) {
    const { organizationId } = candidate;
    return this.database.client.$transaction(async (tx) => {
      await lockOrganization(tx, organizationId);
      if (!(await workspaceCanRun(tx, organizationId, openWorkspace)))
        return false;
      const where = { organizationId_id: { organizationId, id: candidate.id } };
      const lead = await tx.lead.findUnique({ where });
      // A lead converted, reopened or rescheduled meanwhile is left alone.
      if (
        !lead?.reopenOn ||
        lead.status !== 'DISQUALIFIED' ||
        lead.reopenOn.getTime() !== candidate.reopenOn?.getTime()
      )
        return false;
      const setting = await tx.organizationSetting.findUnique({
        where: { organizationId },
        select: { timeZone: true },
      });
      const today = localDay(setting?.timeZone ?? 'UTC', now);
      if (lead.reopenOn.toISOString().slice(0, 10) > today) return false;
      const actor = await this.actor(tx, lead);
      const name = [lead.firstName, lead.lastName].filter(Boolean).join(' ');
      let title: string;
      if (lead.reopenCount >= REOPEN_LIMIT) {
        await tx.lead.update({ where, data: { reopenOn: null } });
        title = `Decide whether to keep ${name}`;
      } else {
        await moveLeadStatus(tx, {
          organizationId,
          lead,
          to: 'NEW',
          cause: 'REOPEN',
          actor,
          reopened: true,
        });
        title = `Reconnect with ${name}`;
      }
      const task = await tx.recordActivity.create({
        data: {
          organizationId,
          leadId: lead.id,
          kind: 'TASK',
          source: 'AUTOMATION',
          title: title.slice(0, 140),
          dueDate: new Date(`${today}T00:00:00.000Z`),
          assigneeMembershipId: await this.assignee(tx, lead),
        },
        select: { id: true },
      });
      if (actor)
        await writeAudit(tx, {
          organizationId,
          actorUserId: actor.userId,
          action: 'activity.created',
          resourceId: task.id,
          resourceLabel: 'CRM activity',
        });
      return true;
    });
  }

  /** The member who set the reopen date, while they remain a member. */
  private async actor(
    tx: Prisma.TransactionClient,
    lead: Lead,
  ): Promise<LeadActor | null> {
    const change = await tx.leadStatusChange.findFirst({
      where: {
        organizationId: lead.organizationId,
        leadId: lead.id,
        toStatus: 'DISQUALIFIED',
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { actorMembershipId: true },
    });
    if (!change?.actorMembershipId) return null;
    const member = await tx.organizationMembership.findUnique({
      where: {
        organizationId_id: {
          organizationId: lead.organizationId,
          id: change.actorMembershipId,
        },
      },
      select: { id: true, userId: true, user: { select: { name: true } } },
    });
    return member
      ? {
          membershipId: member.id,
          userId: member.userId,
          name: member.user.name.slice(0, 100),
        }
      : null;
  }

  /** The owner, when they can still read the lead and keep tasks. */
  private async assignee(tx: Prisma.TransactionClient, lead: Lead) {
    if (!lead.ownerMembershipId) return null;
    const owner = await tx.organizationMembership.findUnique({
      where: {
        organizationId_id: {
          organizationId: lead.organizationId,
          id: lead.ownerMembershipId,
        },
      },
      include: { role: { include: roleGrantsInclude } },
    });
    const grants = owner ? roleAuthority(owner.role).permissions : [];
    return grants.includes('activities.write') && grants.includes('leads.read')
      ? owner!.id
      : null;
  }
}
