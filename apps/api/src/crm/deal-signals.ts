import type { SalesSignal } from '@crm/contracts';
import { scopedOrganization } from '../authorization/authorization.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';

export const signalWeights = {
  PAST_CLOSE_DATE: 3,
  OVERDUE_TASK: 2,
  STALE: 2,
  MISSING_CLOSE_DATE: 1,
  MISSING_AMOUNT: 1,
  UNASSIGNED: 1,
} satisfies Record<SalesSignal, number>;

export function dealSignalDates(now = new Date()) {
  const today = new Date(now.toISOString().slice(0, 10));
  const stale = new Date(today);
  stale.setUTCDate(stale.getUTCDate() - 14);
  return { today, stale };
}

export function overdueDealTask(context: TenantContext, today: Date) {
  return {
    organizationId: context.organizationId,
    organization: scopedOrganization(context, 'activities.read'),
    kind: 'TASK',
    completedAt: null,
    dueDate: { lt: today },
  } satisfies Prisma.RecordActivityWhereInput;
}

/** The query form of each signal that `collectDealSignals` reports. */
export function dealSignalFilters(
  context: TenantContext,
  { today, stale }: ReturnType<typeof dealSignalDates>,
) {
  return {
    PAST_CLOSE_DATE: { expectedCloseDate: { lt: today } },
    OVERDUE_TASK: {
      recordActivities: { some: overdueDealTask(context, today) },
    },
    STALE: { updatedAt: { lte: stale } },
    MISSING_CLOSE_DATE: { expectedCloseDate: null },
    MISSING_AMOUNT: { amount: null },
    UNASSIGNED: { ownerMembershipId: null },
  } satisfies Record<SalesSignal, Prisma.DealWhereInput>;
}

export function collectDealSignals(
  record: {
    expectedCloseDate: Date | null;
    amount: Prisma.Decimal | null;
    ownerMembershipId: string | null;
    updatedAt: Date;
    recordActivities: { id: string }[];
  },
  { today, stale }: ReturnType<typeof dealSignalDates>,
): SalesSignal[] {
  const signals: SalesSignal[] = [];
  if (record.recordActivities.length) signals.push('OVERDUE_TASK');
  if (!record.expectedCloseDate) signals.push('MISSING_CLOSE_DATE');
  else if (record.expectedCloseDate < today) signals.push('PAST_CLOSE_DATE');
  if (record.amount === null) signals.push('MISSING_AMOUNT');
  if (record.ownerMembershipId === null) signals.push('UNASSIGNED');
  if (record.updatedAt <= stale) signals.push('STALE');
  return signals;
}
