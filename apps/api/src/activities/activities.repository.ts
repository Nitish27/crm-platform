import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  MAX_ACTIVITY_COUNT,
  activityKindSchema,
  type ActivityCounts,
  type ActivityCountsQuery,
  type ActivityQuery,
  type TaskSummary,
  type TaskSummaryQuery,
} from '@crm/contracts';
import {
  AuthorizationService,
  roleAuthority,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import { pageCursor } from '../collaboration/collaboration.repository.js';
import { invalidCursor } from '../crm/crm-records.js';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import {
  activityDisplay,
  activityResult,
  presentActivities,
} from './activity-presenter.js';
import { feedFilters } from './activity-filters.js';
import { activityScope, requireActivityParent } from './activity-scope.js';
import { taskFilters } from './task-filters.js';
import { workspaceDay } from './workspace-day.js';

const MAX_SUMMARY_ASSIGNEES = 20;

type Position = {
  id: string;
  occurredAt: Date;
  dueDate: Date | null;
  completedAt: Date | null;
};

/** Rows after the cursor in the same order the list is sorted. */
function afterActivity(
  cursor: Position | null,
  sort: ActivityQuery['sort'],
): Prisma.RecordActivityWhereInput {
  if (!cursor) return {};
  const { id, occurredAt, dueDate, completedAt } = cursor;
  if (sort === 'completed')
    return completedAt
      ? {
          OR: [
            { completedAt: { lt: completedAt } },
            { completedAt, id: { lt: id } },
          ],
        }
      : {};
  if (sort === 'newest')
    return {
      OR: [{ occurredAt: { lt: occurredAt } }, { occurredAt, id: { lt: id } }],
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

const orders = {
  /** By when it happened, so an entry logged later sits on its own day. */
  newest: [{ occurredAt: 'desc' }, { id: 'desc' }],
  due: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
  completed: [{ completedAt: 'desc' }, { id: 'desc' }],
} satisfies Record<
  ActivityQuery['sort'],
  Prisma.RecordActivityOrderByWithRelationInput[]
>;

@Injectable()
export class ActivitiesRepository {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}

  /** The feed's conditions, once the record and people filters are allowed. */
  private async feedConditions(
    context: TenantContext,
    query: ActivityCountsQuery & { pinned?: 'true' | undefined },
  ): Promise<Prisma.RecordActivityWhereInput[]> {
    const db = this.database.client;
    if (query.recordKind && query.recordId)
      await requireActivityParent(db, context, {
        kind: query.recordKind,
        id: query.recordId,
      });
    if (query.author && query.author !== 'me' && query.author !== 'automation')
      await this.authorization.require(context, 'members.read');
    return feedFilters(context, query);
  }

  async list(context: TenantContext, query: ActivityQuery) {
    await this.authorization.require(context, 'activities.read');
    const db = this.database.client;
    if (query.assignee && query.assignee !== 'unassigned')
      await this.authorization.require(context, 'members.read');
    const where: Prisma.RecordActivityWhereInput = {
      ...activityScope(context),
      ...(query.kind ? { kind: query.kind } : {}),
      AND: [
        ...(await this.feedConditions(context, query)),
        ...(await taskFilters(db, context, query)),
      ],
    };
    const cursor = query.cursor
      ? await db.recordActivity.findFirst({
          where: { ...where, id: query.cursor },
          select: {
            id: true,
            occurredAt: true,
            dueDate: true,
            completedAt: true,
          },
        })
      : null;
    if (query.cursor && !cursor) throw invalidCursor();
    const [total, rows] = await Promise.all([
      db.recordActivity.count({ where }),
      db.recordActivity.findMany({
        where: { AND: [where, afterActivity(cursor, query.sort)] },
        include: activityDisplay,
        orderBy: orders[query.sort],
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

  /** How many entries of each type match the feed's other filters. */
  async counts(
    context: TenantContext,
    query: ActivityCountsQuery,
  ): Promise<ActivityCounts> {
    await this.authorization.require(context, 'activities.read');
    const db = this.database.client;
    const where: Prisma.RecordActivityWhereInput = {
      ...activityScope(context),
      AND: await this.feedConditions(context, query),
    };
    const count = async (extra: Prisma.RecordActivityWhereInput) =>
      (
        await db.recordActivity.findMany({
          where: { ...where, ...extra },
          select: { id: true },
          take: MAX_ACTIVITY_COUNT + 1,
        })
      ).length;
    const kinds = activityKindSchema.options;
    const [all, ...byKind] = await Promise.all([
      count({}),
      ...kinds.map((kind) => count({ kind })),
    ]);
    return {
      counts: {
        ALL: all!,
        ...(Object.fromEntries(
          kinds.map((kind, index) => [kind, byKind[index]!]),
        ) as Omit<ActivityCounts['counts'], 'ALL'>),
      },
    };
  }

  async read(context: TenantContext, id: string) {
    await this.authorization.require(context, 'activities.read');
    const db = this.database.client;
    const row = await db.recordActivity.findFirst({
      where: { ...activityScope(context), id },
      include: activityDisplay,
    });
    if (!row) throw new NotFoundException();
    return activityResult(db, context, row);
  }

  /** The counts above the board, and who has open work. */
  async taskSummary(
    context: TenantContext,
    { scope }: TaskSummaryQuery,
  ): Promise<TaskSummary> {
    const actor = await this.authorization.require(context, 'activities.read');
    const db = this.database.client;
    const { day, date } = await workspaceDay(db, context.organizationId);
    const open: Prisma.RecordActivityWhereInput = {
      ...activityScope(context),
      kind: 'TASK',
      completedAt: null,
      ...(scope === 'mine'
        ? { assigneeMembershipId: context.membershipId }
        : {}),
    };
    const count = (where: Prisma.RecordActivityWhereInput) =>
      db.recordActivity.count({ where: { ...open, ...where } });
    const seesPeople =
      scope === 'all' &&
      roleAuthority(actor.role).permissions.includes('members.read');
    const [total, overdue, today, high, groups] = await Promise.all([
      count({}),
      count({ dueDate: { lt: date } }),
      count({ dueDate: date }),
      count({ priority: 'HIGH' }),
      seesPeople
        ? db.recordActivity.groupBy({
            by: ['assigneeMembershipId'],
            where: { ...open, assigneeMembershipId: { not: null } },
            _count: { id: true },
            orderBy: [
              { _count: { id: 'desc' } },
              { assigneeMembershipId: 'asc' },
            ],
          })
        : null,
    ]);
    const busiest = (groups ?? [])
      .slice(0, MAX_SUMMARY_ASSIGNEES)
      .flatMap(({ assigneeMembershipId: id }) => (id ? [id] : []));
    const members = busiest.length
      ? await db.organizationMembership.findMany({
          where: {
            id: { in: busiest },
            organizationId: context.organizationId,
            organization: scopedOrganization(context, 'members.read'),
          },
          select: { id: true, user: { select: { name: true } } },
        })
      : [];
    return {
      today: day,
      counts: { open: total, overdue, today, high },
      assignees:
        groups &&
        busiest.flatMap((id) => {
          const member = members.find((entry) => entry.id === id);
          return member ? [{ id, name: member.user.name }] : [];
        }),
      moreAssignees: Math.max(0, (groups?.length ?? 0) - MAX_SUMMARY_ASSIGNEES),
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
