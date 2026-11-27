import { Inject, Injectable } from '@nestjs/common';
import {
  ROLE_KEYS,
  type CollaborationQuery,
  type WorkspaceAccess,
} from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { AuthError } from '../auth/auth-error.js';
import {
  AuthorizationService,
  roleAuthority,
  roleGrantsInclude,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import {
  canAssignRole,
  canManageRole,
} from '../authorization/permission-policy.js';

export function presentRole(role: {
  id: string;
  key: (typeof ROLE_KEYS)[number];
  name: string;
}) {
  return { id: role.id, key: role.key, name: role.name };
}
export function afterCursor(
  cursor: { id: string; createdAt: Date } | null,
): Prisma.OrganizationMembershipWhereInput {
  return cursor
    ? {
        OR: [
          { createdAt: { gt: cursor.createdAt } },
          { createdAt: cursor.createdAt, id: { gt: cursor.id } },
        ],
      }
    : {};
}
export function pageCursor(rows: { id: string }[], limit: number) {
  return rows.length > limit ? rows[limit - 1]!.id : null;
}

@Injectable()
export class CollaborationRepository {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}

  async access(context: TenantContext): Promise<WorkspaceAccess> {
    const member = await this.authorization.require(
      context,
      'organization.read',
    );
    const authority = roleAuthority(member.role);
    const roles = await this.database.client.role.findMany({
      where: {
        organizationId: context.organizationId,
        organization: scopedOrganization(context, 'organization.read'),
      },
      include: roleGrantsInclude,
    });
    const assignable = authority.permissions.some(
      (key) => key === 'members.invite' || key === 'members.update',
    )
      ? roles.filter((role) => canAssignRole(authority, roleAuthority(role)))
      : [];
    return {
      organizationId: context.organizationId,
      membershipId: member.id,
      role: presentRole(member.role),
      permissions: authority.permissions,
      assignableRoles: ROLE_KEYS.flatMap((key) =>
        assignable.filter((role) => role.key === key).map(presentRole),
      ),
    };
  }
  async roles(context: TenantContext) {
    await this.authorization.require(context, 'roles.read');
    const roles = await this.database.client.role.findMany({
      where: {
        organizationId: context.organizationId,
        organization: scopedOrganization(context, 'roles.read'),
      },
      include: roleGrantsInclude,
    });
    return {
      roles: ROLE_KEYS.flatMap((key) =>
        roles
          .filter((role) => role.key === key)
          .map((role) => ({
            ...presentRole(role),
            permissions: roleAuthority(role).permissions,
          })),
      ),
    };
  }
  async members(context: TenantContext, query: CollaborationQuery) {
    const actor = await this.authorization.require(context, 'members.read');
    const authority = roleAuthority(actor.role);
    const where: Prisma.OrganizationMembershipWhereInput = {
      organizationId: context.organizationId,
      organization: scopedOrganization(context, 'members.read'),
      ...(query.q
        ? {
            user: {
              OR: [
                { name: { contains: query.q, mode: 'insensitive' } },
                { email: { contains: query.q, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };
    const cursor = query.cursor
      ? await this.database.client.organizationMembership.findFirst({
          where: { ...where, id: query.cursor },
          select: { id: true, createdAt: true },
        })
      : null;
    if (query.cursor && !cursor)
      throw new AuthError('INVALID_INPUT', {
        cursor: 'This page is no longer available. Start from the first page.',
      });
    const [total, owners, rows] = await Promise.all([
      this.database.client.organizationMembership.count({ where }),
      this.database.client.organizationMembership.count({
        where: {
          organizationId: context.organizationId,
          organization: scopedOrganization(context, 'members.read'),
          role: { key: 'OWNER' },
        },
      }),
      this.database.client.organizationMembership.findMany({
        where: { ...where, ...afterCursor(cursor) },
        include: {
          user: { select: { id: true, name: true, email: true } },
          role: true,
          teamMemberships: {
            take: 10,
            orderBy: { createdAt: 'asc' },
            include: { team: { select: { id: true, name: true } } },
          },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: query.limit + 1,
      }),
    ]);
    return {
      total,
      nextCursor: pageCursor(rows, query.limit),
      members: rows.slice(0, query.limit).map((row) => {
        const lastOwner = row.role.key === 'OWNER' && owners <= 1;
        const manageable = canManageRole(authority, row.role.key) && !lastOwner;
        return {
          id: row.id,
          user: row.user,
          role: presentRole(row.role),
          joinedAt: row.createdAt.toISOString(),
          status: 'ACTIVE' as const,
          teams: row.teamMemberships.map((membership) => membership.team),
          lastOwner,
          canChangeRole:
            authority.permissions.includes('members.update') && manageable,
          canRemove:
            authority.permissions.includes('members.remove') && manageable,
        };
      }),
    };
  }
}
