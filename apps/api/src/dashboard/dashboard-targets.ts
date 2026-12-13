import type { DashboardPeriod, DashboardTarget } from '@crm/contracts';
import { scopedOrganization } from '../authorization/authorization.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { daysInMonth, eachDay, monthOf, monthsIn } from './dashboard-period.js';
import type { DashboardScope } from './dashboard-scope.js';

/**
 * Monthly targets spread evenly over the days of their month, so a part of a
 * month has a fair share. Targets belong to the whole workspace.
 */
export async function dailyTargets(
  { db, context, filters, currency }: DashboardScope,
  period: DashboardPeriod,
): Promise<{
  target: DashboardTarget;
  on: (day: string) => Prisma.Decimal | null;
}> {
  const none = (status: 'filtered' | 'missing') => ({
    target: { status },
    on: () => null,
  });
  if (filters.owner || filters.teamId || filters.pipelineId)
    return none('filtered');
  if (!currency) return none('missing');
  const months = monthsIn(period);
  const rows = await db.salesTarget.findMany({
    where: {
      organizationId: context.organizationId,
      organization: scopedOrganization(context, 'sales.read'),
      currency,
      month: { in: months.map((month) => new Date(`${month}T00:00:00.000Z`)) },
    },
    select: { month: true, amount: true },
  });
  if (rows.length < months.length) return none('missing');
  const rates = new Map(
    rows.map(({ month, amount }) => {
      const first = month.toISOString().slice(0, 10);
      return [first, amount.div(daysInMonth(first))];
    }),
  );
  const on = (day: string) => rates.get(monthOf(day)) ?? null;
  const amount = eachDay(period).reduce(
    (sum, day) => sum.plus(on(day) ?? 0),
    new Prisma.Decimal(0),
  );
  return { target: { status: 'set', amount: amount.toFixed(2) }, on };
}
