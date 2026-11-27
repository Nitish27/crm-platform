import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_ACTIONS, type AuditQuery } from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  AuthorizationService,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { AuthError } from '../auth/auth-error.js';
import { pageCursor } from '../collaboration/collaboration.repository.js';
import { presentAudit } from './audit-presenter.js';

@Injectable()
export class AuditRepository {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}
  async workspace(context: TenantContext, query: AuditQuery) {
    await this.authorization.require(context, 'audit.read');
    return this.list(
      {
        organizationId: context.organizationId,
        accountUserId: null,
        organization: scopedOrganization(context, 'audit.read'),
      },
      query,
    );
  }
  async account(userId: string, query: AuditQuery) {
    return this.list({ accountUserId: userId, organizationId: null }, query);
  }
  private async list(scope: Prisma.AuditLogWhereInput, query: AuditQuery) {
    const matches = Object.entries(AUDIT_ACTIONS)
      .filter(([, value]) =>
        value.label.toLowerCase().includes(query.q.toLowerCase()),
      )
      .map(([key]) => key);
    const where: Prisma.AuditLogWhereInput = {
      AND: [
        scope,
        ...(query.q
          ? [
              {
                OR: [
                  {
                    actorName: {
                      contains: query.q,
                      mode: 'insensitive' as const,
                    },
                  },
                  {
                    resourceLabel: {
                      contains: query.q,
                      mode: 'insensitive' as const,
                    },
                  },
                  {
                    action: { contains: query.q, mode: 'insensitive' as const },
                  },
                  { action: { in: matches } },
                ],
              },
            ]
          : []),
        ...(query.action ? [{ action: query.action }] : []),
        ...(query.from || query.to
          ? [
              {
                createdAt: {
                  ...(query.from ? { gte: new Date(query.from) } : {}),
                  ...(query.to ? { lte: new Date(query.to) } : {}),
                },
              },
            ]
          : []),
      ],
    };
    const db = this.database.client;
    const cursor = query.cursor
      ? await db.auditLog.findFirst({
          where: { AND: [where, { id: query.cursor }] },
          select: { id: true, createdAt: true },
        })
      : null;
    if (query.cursor && !cursor)
      throw new AuthError('INVALID_INPUT', {
        cursor: 'This page is no longer available. Start from the first page.',
      });
    const [total, rows] = await Promise.all([
      db.auditLog.count({ where }),
      db.auditLog.findMany({
        where: {
          AND: [
            where,
            ...(cursor
              ? [
                  {
                    OR: [
                      { createdAt: { lt: cursor.createdAt } },
                      { createdAt: cursor.createdAt, id: { gt: cursor.id } },
                    ],
                  },
                ]
              : []),
          ],
        },
        include: { actor: { select: { name: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: query.limit + 1,
      }),
    ]);
    return {
      total,
      nextCursor: pageCursor(rows, query.limit),
      events: rows.slice(0, query.limit).map(presentAudit),
    };
  }
}
