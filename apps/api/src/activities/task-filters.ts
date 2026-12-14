import type { ActivityQuery, TaskDue } from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { workspaceDay } from './workspace-day.js';

const DAY = 24 * 60 * 60 * 1000;

/** The due days each group covers, counted from today in the workspace. */
function dueIn(due: TaskDue, today: Date): Prisma.RecordActivityWhereInput {
  const week = new Date(today.getTime() + 7 * DAY);
  switch (due) {
    case 'overdue':
      return { dueDate: { lt: today } };
    case 'today':
      return { dueDate: today };
    case 'next7':
      return { dueDate: { gt: today, lte: week } };
    case 'later':
      return { dueDate: { gt: week } };
    case 'none':
      return { dueDate: null };
  }
}

/** Each filter is its own condition, so any two can be combined. */
export async function taskFilters(
  db: Prisma.TransactionClient,
  context: TenantContext,
  query: ActivityQuery,
): Promise<Prisma.RecordActivityWhereInput[]> {
  const { taskState, taskStatus, due, priority, assignee, completedDays } =
    query;
  const where: Prisma.RecordActivityWhereInput[] = [];
  if (query.mine) where.push({ assigneeMembershipId: context.membershipId });
  if (assignee)
    where.push({
      assigneeMembershipId: assignee === 'unassigned' ? null : assignee,
    });
  if (taskState)
    where.push({
      completedAt: taskState === 'completed' ? { not: null } : null,
    });
  if (taskStatus)
    where.push(
      taskStatus === 'DONE'
        ? { completedAt: { not: null } }
        : { completedAt: null, stage: taskStatus },
    );
  if (priority) where.push({ priority });
  if (completedDays)
    where.push({
      completedAt: { gte: new Date(Date.now() - completedDays * DAY) },
    });
  if (due || taskState === 'overdue') {
    const { date } = await workspaceDay(db, context.organizationId);
    if (due) where.push(dueIn(due, date));
    if (taskState === 'overdue') where.push(dueIn('overdue', date));
  }
  return where;
}
