import { Inject, Injectable } from '@nestjs/common';
import type {
  CrmErrorCode,
  SalesReport,
  SalesReportQuery,
  SalesTargetInput,
} from '@crm/contracts';
import { writeAudit } from '../audit/audit-writer.js';
import {
  AuthorizationService,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { SafeProblem } from '../common/safe-problem.js';
import { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';

const reportGrants = ['sales.read', 'deals.read', 'pipelines.read'] as const;
const firstDay = (month: string) => new Date(month + '-01T00:00:00.000Z');
const presentTarget = ({
  amount,
  revision,
}: {
  amount: Prisma.Decimal;
  revision: number;
}) => ({
  amount: amount.toFixed(2),
  revision,
});

@Injectable()
export class SalesService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
  ) {}

  private async requireReport(
    context: TenantContext,
    db: Prisma.TransactionClient,
  ) {
    for (const grant of reportGrants)
      await this.authorization.require(context, grant, db);
  }

  report(context: TenantContext, query: SalesReportQuery) {
    const { organizationId } = context;
    const from = firstDay(query.month);
    const to = new Date(from);
    to.setUTCMonth(to.getUTCMonth() + 1);
    const period = { gte: from, lt: to };
    const scope = {
      organizationId,
      AND: reportGrants.map((grant) => ({
        organization: scopedOrganization(context, grant),
      })),
    };
    const base = { ...scope, currency: query.currency };
    return this.database.client.$transaction(
      async (db): Promise<SalesReport> => {
        await this.requireReport(context, db);
        const open = {
          ...base,
          stage: { kind: 'OPEN' },
        } satisfies Prisma.DealWhereInput;
        const closed = {
          ...base,
          stage: { kind: { in: ['WON', 'LOST'] } },
        } satisfies Prisma.DealWhereInput;
        const group = (where: Prisma.DealWhereInput) =>
          db.deal.groupBy({
            by: ['stageId'],
            where,
            _sum: { amount: true },
            _count: { _all: true, amount: true },
          });
        const pipelines = await db.salesPipeline.findMany({
          where: scope,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            name: true,
            stages: {
              orderBy: [{ position: 'asc' }, { id: 'asc' }],
              select: { id: true, name: true, kind: true, probability: true },
            },
          },
        });
        const openTotals = await group({ ...open, expectedCloseDate: period });
        const closedTotals = await group({ ...closed, closedAt: period });
        const undatedOpenCount = await db.deal.count({
          where: { ...open, expectedCloseDate: null },
        });
        const undatedClosedCount = await db.deal.count({
          where: { ...closed, closedAt: null },
        });
        const target = await db.salesTarget.findFirst({
          where: { ...base, month: from },
        });

        const totals = new Map(
          [...openTotals, ...closedTotals].map((row) => [row.stageId, row]),
        );
        const zero = new Prisma.Decimal(0);
        let wonAmount = zero;
        let wonCount = 0;
        let lostCount = 0;
        let wonWithoutAmount = 0;
        let openAmount = zero;
        let forecast = zero;
        let openCount = 0;
        let openWithoutAmount = 0;
        const stages = pipelines.flatMap((pipeline) =>
          pipeline.stages.map((stage) => {
            const row = totals.get(stage.id);
            const amount = row?._sum.amount ?? zero;
            const count = row?._count._all ?? 0;
            const unpriced = count - (row?._count.amount ?? 0);
            const weighted =
              stage.kind === 'OPEN'
                ? amount.times(stage.probability).div(100)
                : null;
            if (weighted) {
              openCount += count;
              openAmount = openAmount.plus(amount);
              forecast = forecast.plus(weighted);
              openWithoutAmount += unpriced;
            } else if (stage.kind === 'WON') {
              wonCount += count;
              wonAmount = wonAmount.plus(amount);
              wonWithoutAmount += unpriced;
            } else {
              lostCount += count;
            }
            return {
              id: stage.id,
              pipelineId: pipeline.id,
              pipelineName: pipeline.name,
              stageName: stage.name,
              kind: stage.kind,
              probability: stage.probability,
              count,
              amount: amount.toFixed(2),
              forecastAmount: weighted?.toFixed(2) ?? null,
            };
          }),
        );
        const closedCount = wonCount + lostCount;
        return {
          ...query,
          wonAmount: wonAmount.toFixed(2),
          wonCount,
          lostCount,
          wonWithoutAmount,
          winRate: closedCount
            ? Math.round((wonCount * 1000) / closedCount) / 10
            : null,
          openAmount: openAmount.toFixed(2),
          forecastAmount: forecast.toFixed(2),
          openCount,
          openWithoutAmount,
          undatedOpenCount,
          undatedClosedCount,
          target: target ? presentTarget(target) : null,
          stages,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  updateTarget(scope: CollaborationScope, input: SalesTargetInput) {
    return this.transactions.run(scope, 'sales.targets.manage', async (db) => {
      await this.requireReport(scope.tenant, db);
      const key = {
        organizationId: scope.tenant.organizationId,
        month: firstDay(input.month),
        currency: input.currency,
      };
      const where = { organizationId_month_currency: key };
      const current = await db.salesTarget.findUnique({ where });
      if ((current?.revision ?? null) !== input.revision)
        throw new SafeProblem<CrmErrorCode>(
          'CRM_RECORD_CONFLICT',
          409,
          'This target changed after you opened it. Reload the report and reopen the target editor.',
        );
      const amount = new Prisma.Decimal(input.amount);
      if (current?.amount.equals(amount))
        return { target: presentTarget(current) };
      const saved = current
        ? await db.salesTarget.update({
            where,
            data: { amount, revision: { increment: 1 } },
          })
        : await db.salesTarget.create({ data: { ...key, amount } });
      await writeAudit(db, {
        organizationId: key.organizationId,
        actorUserId: scope.account.userId,
        action: 'sales.target_saved',
        resourceId: saved.id,
        resourceLabel: 'Monthly sales target',
      });
      return { target: presentTarget(saved) };
    });
  }
}
