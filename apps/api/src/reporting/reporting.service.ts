import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  REPORT_KINDS,
  canReadReport,
  reportFilterSchema,
  reportResultSchema,
  type ReportFilter,
  type ReportInput,
  type ReportUpdate,
  type SavedReport as SavedView,
} from '@crm/contracts';
import { writeAudit } from '../audit/audit-writer.js';
import {
  AuthorizationService,
  roleAuthority,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import { CollaborationError } from '../authorization/collaboration-error.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { SafeProblem } from '../common/safe-problem.js';
import { requireRevision } from '../crm/crm-records.js';
import { Prisma, type SavedReport } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { computeReport } from './report-data.js';

const MAX_REPORTS = 50;
export const filterFor = (row: SavedReport) =>
  reportFilterSchema.parse({ kind: row.kind, days: row.days });
export const nextReportAt = (schedule: string, now = new Date()) => {
  if (schedule === 'NONE') return null;
  const next = new Date(now);
  next.setUTCHours(0, 0, 0, 0);
  next.setUTCDate(next.getUTCDate() + (schedule === 'DAILY' ? 1 : 7));
  return next;
};
function present(row: SavedReport): SavedView {
  return {
    ...filterFor(row),
    id: row.id,
    name: row.name,
    pinned: row.pinned,
    schedule: row.schedule as SavedView['schedule'],
    revision: row.revision,
    nextRunAt: row.nextRunAt?.toISOString() ?? null,
    lastRunAt: row.lastRunAt?.toISOString() ?? null,
  };
}

@Injectable()
export class ReportingService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
  ) {}

  async list(context: TenantContext) {
    const actor = await this.authorization.require(context, 'reports.read');
    const { permissions } = roleAuthority(actor.role);
    const visibleKinds = REPORT_KINDS.filter((kind) =>
      canReadReport(permissions, kind),
    );
    const rows = await this.database.client.savedReport.findMany({
      where: {
        organizationId: context.organizationId,
        kind: { in: visibleKinds },
        organization: scopedOrganization(context, 'reports.read'),
      },
      orderBy: [{ pinned: 'desc' }, { name: 'asc' }, { id: 'asc' }],
      take: MAX_REPORTS,
    });
    return { reports: rows.map(present) };
  }

  async preview(context: TenantContext, filter: ReportFilter) {
    return this.database.client.$transaction(
      async (db) => {
        const actor = await this.authorization.require(
          context,
          'reports.read',
          db,
        );
        if (!canReadReport(roleAuthority(actor.role).permissions, filter.kind))
          throw new CollaborationError('FORBIDDEN');
        return computeReport(db, context, filter);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async read(
    context: TenantContext,
    id: string,
    snapshot: true,
  ): Promise<{ snapshot: ReturnType<typeof reportResultSchema.parse> | null }>;
  async read(
    context: TenantContext,
    id: string,
    snapshot?: false,
  ): Promise<ReturnType<typeof reportResultSchema.parse>>;
  async read(context: TenantContext, id: string, snapshot = false) {
    return this.database.client.$transaction(
      async (db) => {
        const actor = await this.authorization.require(
          context,
          'reports.read',
          db,
        );
        const row = await db.savedReport.findFirst({
          where: {
            id,
            organizationId: context.organizationId,
            organization: scopedOrganization(context, 'reports.read'),
          },
        });
        if (!row) throw new NotFoundException();
        const filter = filterFor(row);
        if (!canReadReport(roleAuthority(actor.role).permissions, filter.kind))
          throw new CollaborationError('FORBIDDEN');
        if (snapshot)
          return {
            snapshot: row.snapshot
              ? reportResultSchema.parse(row.snapshot)
              : null,
          };
        return computeReport(db, context, filter);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  save(
    scope: CollaborationScope,
    input: ReportInput | ReportUpdate,
    id?: string,
  ) {
    return this.transactions.run(scope, 'reports.manage', async (db, actor) => {
      if (!canReadReport(roleAuthority(actor.role).permissions, input.kind))
        throw new CollaborationError('FORBIDDEN');
      const { organizationId, userId, membershipId } = scope.tenant;
      const where = id ? { organizationId_id: { organizationId, id } } : null;
      const current = where ? await db.savedReport.findUnique({ where }) : null;
      if (where && !current) throw new NotFoundException();
      if (current && 'revision' in input)
        requireRevision(current, input.revision);
      if (
        !current &&
        (await db.savedReport.count({ where: { organizationId } })) >=
          MAX_REPORTS
      )
        throw new SafeProblem(
          'CRM_RECORD_CONFLICT',
          409,
          'This workspace already has 50 saved reports.',
        );
      if (
        input.pinned &&
        !current?.pinned &&
        (await db.savedReport.count({
          where: { organizationId, pinned: true },
        })) >= 6
      )
        throw new SafeProblem(
          'CRM_RECORD_CONFLICT',
          409,
          'Unpin a report before adding another dashboard card.',
        );
      const reset =
        current && (current.kind !== input.kind || current.days !== input.days);
      const keepSchedule =
        current?.schedule === input.schedule && !reset && current.nextRunAt;
      const { kind, days, name, pinned, schedule } = input;
      const data = {
        kind,
        days,
        name,
        pinned,
        schedule,
        organizationId,
        createdByUserId: userId,
        createdByMemberId: membershipId,
        nextRunAt: keepSchedule || nextReportAt(schedule),
      };
      const row = where
        ? await db.savedReport.update({
            where,
            data: {
              ...data,
              revision: { increment: 1 },
              ...(reset && { snapshot: Prisma.DbNull, lastRunAt: null }),
            },
          })
        : await db.savedReport.create({ data });
      await writeAudit(db, {
        organizationId,
        actorUserId: userId,
        action: 'report.saved',
        resourceId: row.id,
        resourceLabel: 'Workspace report',
      });
      return { report: present(row) };
    });
  }

  remove(scope: CollaborationScope, id: string, revision: number) {
    return this.transactions.run(scope, 'reports.manage', async (db) => {
      const { organizationId, userId } = scope.tenant;
      const where = { organizationId_id: { organizationId, id } };
      const row = await db.savedReport.findUnique({ where });
      if (!row) throw new NotFoundException();
      requireRevision(row, revision);
      await db.savedReport.delete({ where });
      await writeAudit(db, {
        organizationId,
        actorUserId: userId,
        action: 'report.deleted',
        resourceId: id,
        resourceLabel: 'Workspace report',
      });
      return { ok: true as const };
    });
  }
}
