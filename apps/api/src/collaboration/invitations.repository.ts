import { Inject, Injectable } from '@nestjs/common';
import type { CollaborationQuery, InvitationView } from '@crm/contracts';
import type { Invitation, Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  AuthorizationService,
  roleAuthority,
  roleGrantsInclude,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import { canAssignRole } from '../authorization/permission-policy.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { AuthError } from '../auth/auth-error.js';
import {
  afterCursor,
  pageCursor,
  presentRole,
} from './collaboration.repository.js';

export function invitationStatus(
  row: Pick<Invitation, 'acceptedAt' | 'revokedAt' | 'expiresAt'>,
): InvitationView['status'] {
  return row.acceptedAt
    ? 'ACCEPTED'
    : row.revokedAt
      ? 'REVOKED'
      : row.expiresAt <= new Date()
        ? 'EXPIRED'
        : 'PENDING';
}
@Injectable()
export class InvitationsRepository {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}
  async list(context: TenantContext, query: CollaborationQuery) {
    const actor = await this.authorization.require(context, 'members.invite');
    const authority = roleAuthority(actor.role);
    const where: Prisma.InvitationWhereInput = {
      organizationId: context.organizationId,
      organization: scopedOrganization(context, 'members.invite'),
      ...(query.q ? { email: { contains: query.q, mode: 'insensitive' } } : {}),
    };
    const cursor = query.cursor
      ? await this.database.client.invitation.findFirst({
          where: { ...where, id: query.cursor },
          select: { id: true, createdAt: true },
        })
      : null;
    if (query.cursor && !cursor)
      throw new AuthError('INVALID_INPUT', {
        cursor: 'This page is no longer available. Start from the first page.',
      });
    const [total, rows] = await Promise.all([
      this.database.client.invitation.count({ where }),
      this.database.client.invitation.findMany({
        where: { ...where, ...afterCursor(cursor) },
        include: {
          role: { include: roleGrantsInclude },
          inviter: { include: { user: { select: { name: true } } } },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: query.limit + 1,
      }),
    ]);
    return {
      total,
      nextCursor: pageCursor(rows, query.limit),
      invitations: rows.slice(0, query.limit).map((row) => {
        const status = invitationStatus(row);
        const eligible = canAssignRole(authority, roleAuthority(row.role));
        return {
          id: row.id,
          email: row.email,
          role: presentRole(row.role),
          status,
          createdAt: row.createdAt.toISOString(),
          expiresAt: row.expiresAt.toISOString(),
          inviterName: row.inviter.user.name,
          canResend: eligible && (status === 'PENDING' || status === 'EXPIRED'),
          canRevoke: eligible && (status === 'PENDING' || status === 'EXPIRED'),
        };
      }),
    };
  }
}
