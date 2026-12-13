import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ActivityQuery } from '@crm/contracts';
import { AuthorizationService } from '../authorization/authorization.service.js';
import { pageCursor } from '../collaboration/collaboration.repository.js';
import { invalidCursor } from '../crm/crm-records.js';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { activityDisplay, presentActivities } from './activity-presenter.js';
import {
  activityScope,
  parentKey,
  requireActivityParent,
} from './activity-scope.js';
import { workspaceDay } from './workspace-day.js';

type Position = { id: string; createdAt: Date; dueDate: Date | null };

/** Rows after the cursor in the same order the list is sorted. */
function afterActivity(
  cursor: Position | null,
  sort: ActivityQuery['sort'],
): Prisma.RecordActivityWhereInput {
  if (!cursor) return {};
  const { id, createdAt, dueDate } = cursor;
  if (sort === 'newest')
    return {
      OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lt: id } }],
    };
  if (!dueDate) return { dueDate: null, id: { gt: id } };
  return {
    OR: [
      { dueDate: { gt: dueDate } },
      { dueDate, id: { gt: id } },
      { dueDate: null },
    ],
  };
}

@Injectable()
export class ActivitiesRepository {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}

  async list(context: TenantContext, query: ActivityQuery) {
    await this.authorization.require(context, 'activities.read');
    const db = this.database.client;
    const record =
      query.recordKind && query.recordId
        ? { kind: query.recordKind, id: query.recordId }
        : null;
    if (record) await requireActivityParent(db, context, record);
    const where: Prisma.RecordActivityWhereInput = {
      ...activityScope(context),
      ...(record ? parentKey(record) : {}),
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.mine ? { assigneeMembershipId: context.membershipId } : {}),
      ...(query.taskState === 'completed'
        ? { completedAt: { not: null } }
        : query.taskState
          ? { completedAt: null }
          : {}),
      ...(query.taskState === 'overdue'
        ? {
            dueDate: {
              lt: (await workspaceDay(db, context.organizationId)).date,
            },
          }
        : {}),
      ...(query.q
        ? {
            AND: [
              {
                OR: [
                  { title: { contains: query.q, mode: 'insensitive' } },
                  { body: { contains: query.q, mode: 'insensitive' } },
                ],
              },
            ],
          }
        : {}),
    };
    const cursor = query.cursor
      ? await db.recordActivity.findFirst({
          where: { ...where, id: query.cursor },
          select: { id: true, createdAt: true, dueDate: true },
        })
      : null;
    if (query.cursor && !cursor) throw invalidCursor();
    const [total, rows] = await Promise.all([
      db.recordActivity.count({ where }),
      db.recordActivity.findMany({
        where: { AND: [where, afterActivity(cursor, query.sort)] },
        include: activityDisplay,
        orderBy:
          query.sort === 'due'
            ? [{ dueDate: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }]
            : [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
      }),
    ]);
    return {
      total,
      nextCursor: pageCursor(rows, query.limit),
      activities: await presentActivities(
        db,
        context,
        rows.slice(0, query.limit),
      ),
    };
  }

  async download(context: TenantContext, id: string) {
    await this.authorization.require(context, 'activities.read');
    const row = await this.database.client.recordActivity.findFirst({
      where: { ...activityScope(context), kind: 'FILE', id },
      select: { title: true, file: { select: { content: true } } },
    });
    if (!row?.file) throw new NotFoundException();
    return { name: row.title, content: row.file.content };
  }
}
