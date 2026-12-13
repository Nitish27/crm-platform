import {
  salesSignalSchema,
  type DashboardAttention,
  type DashboardAttentionQuery,
  type SalesSignal,
} from '@crm/contracts';
import { scopedOrganization } from '../authorization/authorization.service.js';
import {
  collectDealSignals,
  dealSignalDates,
  dealSignalFilters,
  overdueDealTask,
  signalWeights,
} from '../crm/deal-signals.js';
import { dealLocation, presentDeals } from '../crm/deals.presenter.js';
import { readableDeal } from '../crm/deals.repository.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import type { DashboardActor } from './dashboard-scope.js';

function ownerWhere(
  context: TenantContext,
  { owner, teamId }: DashboardAttentionQuery,
): Prisma.DealWhereInput {
  const { organizationId } = context;
  return {
    ...(owner
      ? {
          ownerMembershipId:
            owner === 'unassigned'
              ? null
              : owner === 'mine'
                ? context.membershipId
                : owner,
        }
      : {}),
    ...(teamId
      ? {
          ownerMembership: {
            teamMemberships: {
              some: {
                teamId,
                organizationId,
                team: {
                  organization: scopedOrganization(context, 'teams.read'),
                },
              },
            },
          },
        }
      : {}),
  };
}

/** Open deals with at least one signal, the most overdue first. */
export async function dealsNeedingAttention(
  { db, context, today }: DashboardActor,
  query: DashboardAttentionQuery,
): Promise<DashboardAttention> {
  const { signal, offset, limit, pipelineId, currency } = query;
  const dates = dealSignalDates(new Date(`${today}T00:00:00.000Z`));
  const signals = dealSignalFilters(context, dates);
  const base: Prisma.DealWhereInput = {
    ...readableDeal(context),
    ...ownerWhere(context, query),
    ...(pipelineId ? { pipelineId } : {}),
    ...(currency ? { currency } : {}),
    stage: { kind: 'OPEN' },
  };
  const where: Prisma.DealWhereInput = {
    AND: [base, signal ? signals[signal] : { OR: Object.values(signals) }],
  };
  const [total, counts, rows] = await Promise.all([
    db.deal.count({ where }),
    Promise.all(
      salesSignalSchema.options.map(
        async (key) =>
          [
            key,
            await db.deal.count({ where: { AND: [base, signals[key]] } }),
          ] as const,
      ),
    ),
    db.deal.findMany({
      where,
      include: {
        ...dealLocation,
        recordActivities: {
          where: overdueDealTask(context, dates.today),
          take: 1,
          select: { id: true },
        },
      },
      orderBy: [
        { expectedCloseDate: { sort: 'asc', nulls: 'last' } },
        { updatedAt: 'asc' },
        { id: 'asc' },
      ],
      skip: offset,
      take: limit,
    }),
  ]);
  const deals = await presentDeals(db, context, rows);
  return {
    total,
    counts: Object.fromEntries(counts) as Record<SalesSignal, number>,
    nextOffset: offset + rows.length < total ? offset + rows.length : null,
    items: rows.flatMap((row, index) => {
      const deal = deals[index];
      const found = collectDealSignals(row, dates).sort(
        (a, b) => signalWeights[b] - signalWeights[a],
      );
      return deal && found.length ? [{ deal, signals: found }] : [];
    }),
  };
}
