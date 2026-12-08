import {
  SALES_RECOMMENDATION_CANDIDATES,
  type SalesReportQuery,
  type SalesSignal,
} from '@crm/contracts';
import { scopedOrganization } from '../authorization/authorization.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { salesScope } from './sales-access.js';

const staleDays = 14;

export async function salesRecommendationCandidates(
  db: Prisma.TransactionClient,
  context: TenantContext,
  filters: SalesReportQuery,
  ids?: string[],
) {
  const today = new Date(new Date().toISOString().slice(0, 10));
  const stale = new Date(today);
  stale.setUTCDate(stale.getUTCDate() - staleDays);
  const nextMonth = new Date(filters.month + '-01T00:00:00.000Z');
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const overdueTask = {
    organizationId: context.organizationId,
    organization: scopedOrganization(context, 'activities.read'),
    kind: 'TASK',
    completedAt: null,
    dueDate: { lt: today },
  } satisfies Prisma.RecordActivityWhereInput;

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
    const signals: SalesSignal[] = [];
    if (row.recordActivities.length) signals.push('OVERDUE_TASK');
    if (!row.expectedCloseDate) signals.push('MISSING_CLOSE_DATE');
    else if (row.expectedCloseDate < today) signals.push('PAST_CLOSE_DATE');
    if (row.amount === null) signals.push('MISSING_AMOUNT');
    if (row.ownerMembershipId === null) signals.push('UNASSIGNED');
    if (row.updatedAt <= stale) signals.push('STALE');
    return { id: row.id, name: row.name, revision: row.revision, signals };
  });
}
