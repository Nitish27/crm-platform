import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { CollaborationQuery } from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  SessionService,
  type SessionContext,
} from '../auth/session.service.js';
import { lockAccount } from '../auth/auth-transactions.js';
import { AuthError } from '../auth/auth-error.js';
import { lockOrganization } from '../authorization/collaboration-transactions.js';
import { pageCursor } from '../collaboration/collaboration.repository.js';

function notificationScope(userId: string): Prisma.NotificationWhereInput {
  return {
    userId,
    recipient: {
      userId,
      role: { permissions: { some: { permission: { key: 'teams.read' } } } },
    },
  };
}
@Injectable()
export class NotificationsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}
  async list(context: SessionContext, query: CollaborationQuery) {
    const where: Prisma.NotificationWhereInput = {
      ...notificationScope(context.userId),
      ...(query.q
        ? {
            OR: [
              { team: { name: { contains: query.q, mode: 'insensitive' } } },
              {
                recipient: {
                  organization: {
                    name: { contains: query.q, mode: 'insensitive' },
                  },
                },
              },
            ],
          }
        : {}),
    };
    const db = this.database.client;
    const cursor = query.cursor
      ? await db.notification.findFirst({
          where: { AND: [where, { id: query.cursor }] },
          select: { id: true, createdAt: true },
        })
      : null;
    if (query.cursor && !cursor)
      throw new AuthError('INVALID_INPUT', {
        cursor: 'This page is no longer available. Start from the first page.',
      });
    const [total, unreadCount, rows] = await Promise.all([
      db.notification.count({ where }),
      db.notification.count({
        where: { ...notificationScope(context.userId), readAt: null },
      }),
      db.notification.findMany({
        where: {
          AND: [
            where,
            ...(cursor
              ? [
                  {
                    OR: [
                      { createdAt: { lt: cursor.createdAt } },
                      { createdAt: cursor.createdAt, id: { lt: cursor.id } },
                    ],
                  },
                ]
              : []),
          ],
        },
        include: {
          team: { select: { name: true } },
          recipient: { include: { organization: { select: { name: true } } } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
      }),
    ]);
    return {
      total,
      unreadCount,
      nextCursor: pageCursor(rows, query.limit),
      notifications: rows.slice(0, query.limit).map((row) => ({
        id: row.id,
        kind: 'TEAM_ASSIGNED' as const,
        organizationId: row.organizationId,
        organizationName: row.recipient.organization.name,
        teamId: row.teamId,
        teamName: row.team.name,
        createdAt: row.createdAt.toISOString(),
        readAt: row.readAt?.toISOString() ?? null,
      })),
    };
  }
  async read(context: SessionContext, id: string) {
    const seed = await this.database.client.notification.findFirst({
      where: { ...notificationScope(context.userId), id },
      select: { organizationId: true },
    });
    if (!seed) throw new NotFoundException();
    return this.database.client.$transaction(async (tx) => {
      await lockAccount(tx, context.userId);
      await lockOrganization(tx, seed.organizationId);
      await this.sessions.assertActive(tx, context);
      const row = await tx.notification.findFirst({
        where: {
          ...notificationScope(context.userId),
          id,
          organizationId: seed.organizationId,
        },
      });
      if (!row) throw new NotFoundException();
      await tx.notification.updateMany({
        where: {
          ...notificationScope(context.userId),
          id,
          organizationId: seed.organizationId,
          readAt: null,
        },
        data: { readAt: new Date() },
      });
      return { ok: true as const };
    });
  }
}
