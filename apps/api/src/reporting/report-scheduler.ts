import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { canReadReport } from '@crm/contracts';
import { lockAccount } from '../auth/auth-transactions.js';
import { hasPlanFeature } from '../billing/entitlements.js';
import {
  roleAuthority,
  verifiedWorkspaceMember,
} from '../authorization/authorization.service.js';
import { lockOrganization } from '../authorization/collaboration-transactions.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  reportsWorkspace,
  workspaceCanRun,
} from '../organizations/workspace-state.js';
import { computeReport } from './report-data.js';
import { filterFor, nextReportAt } from './reporting.service.js';

@Injectable()
export class ReportScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReportScheduler.name);
  private timer?: ReturnType<typeof setInterval>;
  private running: Promise<void> | undefined;
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.flush(), 5_000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }
  async flush() {
    if (this.running) return this.running;
    this.running = this.process().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async process() {
    const db = this.database.client;
    let candidates;
    try {
      candidates = await db.savedReport.findMany({
        where: {
          nextRunAt: { lte: new Date() },
          organization: reportsWorkspace,
        },
        orderBy: [{ nextRunAt: 'asc' }, { id: 'asc' }],
        take: 10,
      });
    } catch {
      this.logger.warn('Scheduled reports are temporarily unavailable');
      return;
    }
    for (const candidate of candidates) {
      try {
        await db.$transaction(async (tx) => {
          await lockAccount(tx, candidate.createdByUserId);
          await lockOrganization(tx, candidate.organizationId);
          if (
            !(await workspaceCanRun(
              tx,
              candidate.organizationId,
              reportsWorkspace,
            ))
          )
            return;
          const where = {
            organizationId_id: {
              organizationId: candidate.organizationId,
              id: candidate.id,
            },
          };
          const current = await tx.savedReport.findUnique({ where });
          const now = new Date();
          if (
            !current?.nextRunAt ||
            current.nextRunAt > now ||
            current.revision !== candidate.revision
          )
            return;
          const context = {
            organizationId: current.organizationId,
            userId: current.createdByUserId,
            membershipId: current.createdByMemberId,
          };
          const actor = await verifiedWorkspaceMember(tx, context);
          const grants = actor ? roleAuthority(actor.role).permissions : [];
          const filter = filterFor(current);
          if (
            !grants.includes('reports.manage') ||
            !canReadReport(grants, filter.kind) ||
            !(await hasPlanFeature(
              tx,
              current.organizationId,
              'scheduledReports',
            ))
          ) {
            await tx.savedReport.update({ where, data: { nextRunAt: null } });
            return;
          }
          const snapshot = await computeReport(tx, context, filter, now);
          await tx.savedReport.update({
            where,
            data: {
              snapshot,
              lastRunAt: now,
              nextRunAt: nextReportAt(current.schedule, now),
            },
          });
        });
      } catch {
        this.logger.warn('A scheduled report could not be refreshed');
      }
    }
  }
}
