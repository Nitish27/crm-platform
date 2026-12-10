import {
  SALES_RECOMMENDATION_CANDIDATES,
  type SalesReportQuery,
} from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { salesScope } from './sales-access.js';
import {
  collectDealSignals,
  dealSignalDates,
  overdueDealTask,
} from './deal-signals.js';

export async function salesRecommendationCandidates(
  db: Prisma.TransactionClient,
  context: TenantContext,
  filters: SalesReportQuery,
  ids?: string[],
) {
  const dates = dealSignalDates();
  const { today, stale } = dates;
  const nextMonth = new Date(filters.month + '-01T00:00:00.000Z');
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const overdueTask = overdueDealTask(context, today);

  const scope = salesScope(context);
  const rows = await db.deal.findMany({
    where: {
      organizationId: scope.organizationId,
      currency: filters.currency,
      stage: { kind: 'OPEN' },
      ...(ids && { id: { in: ids } }),
      AND: [
        ...scope.AND,
        {
          OR: [
            { expectedCloseDate: { lt: nextMonth } },
            { expectedCloseDate: null },
          ],
        },
        {
          OR: [
            { expectedCloseDate: { lt: today } },
            { expectedCloseDate: null },
            { amount: null },
            { ownerMembershipId: null },
            { updatedAt: { lte: stale } },
            { recordActivities: { some: overdueTask } },
          ],
        },
      ],
    },
    orderBy: [
      { expectedCloseDate: { sort: 'asc', nulls: 'last' } },
      { updatedAt: 'asc' },
      { id: 'asc' },
    ],
    select: {
      id: true,
      name: true,
      revision: true,
      expectedCloseDate: true,
      amount: true,
      ownerMembershipId: true,
      updatedAt: true,
      recordActivities: { where: overdueTask, take: 1, select: { id: true } },
    },
    take: SALES_RECOMMENDATION_CANDIDATES,
  });

  return rows.map((row) => {
    const signals = collectDealSignals(row, dates);
    return { id: row.id, name: row.name, revision: row.revision, signals };
  });
}
