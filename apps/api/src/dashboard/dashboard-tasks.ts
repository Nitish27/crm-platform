import type { DashboardPeriod, DashboardSummary } from '@crm/contracts';
import { Prisma } from '../generated/prisma/client.js';
import { instants, tasksFrom, type DashboardScope } from './dashboard-scope.js';

const { sql } = Prisma;

export function completedIn(scope: DashboardScope, period: DashboardPeriod) {
  const { gte, lt } = instants(scope, period);
  return sql`a."completedAt" >= ${gte} AND a."completedAt" < ${lt}`;
}
export const overdueOn = ({ today }: DashboardScope) =>
  sql`a."completedAt" IS NULL AND a."dueDate" < ${today}::date`;

export async function taskSummary(
  scope: DashboardScope,
  period: DashboardPeriod,
  comparison: DashboardPeriod | null,
): Promise<NonNullable<DashboardSummary['tasks']>> {
  const previous = comparison ? completedIn(scope, comparison) : sql`FALSE`;
  const [row] = await scope.db.$queryRaw<
    { completed: number; previous: number; overdue: number }[]
  >`
    SELECT
      (count(*) FILTER (WHERE ${completedIn(scope, period)}))::int AS "completed",
      (count(*) FILTER (WHERE ${previous}))::int AS "previous",
      (count(*) FILTER (WHERE ${overdueOn(scope)}))::int AS "overdue"
    ${tasksFrom(scope)}`;
  return {
    completed: row?.completed ?? 0,
    previousCompleted: comparison ? (row?.previous ?? 0) : null,
    overdue: row?.overdue ?? 0,
  };
}
