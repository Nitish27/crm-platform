import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { permissionKeySchema, type PermissionKey } from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { CollaborationError } from './collaboration-error.js';
import {
  openWorkspace,
  requireOpenWorkspace,
} from '../organizations/workspace-state.js';

export const roleGrantsInclude = {
  permissions: { include: { permission: true } },
} satisfies Prisma.RoleInclude;
export type GrantedRole = Prisma.RoleGetPayload<{
  include: typeof roleGrantsInclude;
}>;
export function roleAuthority(role: GrantedRole) {
  return {
    key: role.key,
    permissions: role.permissions.flatMap((grant) => {
      const key = permissionKeySchema.safeParse(grant.permission.key);
      return key.success ? [key.data] : [];
    }),
  };
}
export function scopedOrganization(
  context: TenantContext,
  permission: PermissionKey,
): Prisma.OrganizationWhereInput {
  return {
    ...openWorkspace,
    id: context.organizationId,
    memberships: {
      some: {
        id: context.membershipId,
        userId: context.userId,
        role: { permissions: { some: { permission: { key: permission } } } },
      },
    },
  };
}
export async function verifiedWorkspaceMember(
  db: Prisma.TransactionClient,
  context: TenantContext,
) {
  return db.organizationMembership.findFirst({
    where: {
      id: context.membershipId,
      organizationId: context.organizationId,
      userId: context.userId,
      user: { emailVerifiedAt: { not: null } },
    },
    include: { role: { include: roleGrantsInclude } },
  });
}

@Injectable()
export class AuthorizationService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}
  async require(
    context: TenantContext,
    permission: PermissionKey,
    tx: Pick<Prisma.TransactionClient, 'organizationMembership'> = this.database
      .client,
  ) {
    const member = await tx.organizationMembership.findFirst({
      where: {
        id: context.membershipId,
        organizationId: context.organizationId,
        userId: context.userId,
      },
      include: {
        role: { include: roleGrantsInclude },
        organization: { select: { suspendedAt: true } },
      },
    });
    if (!member) throw new NotFoundException();
    requireOpenWorkspace(member.organization.suspendedAt);
    if (!roleAuthority(member.role).permissions.includes(permission))
      throw new CollaborationError('FORBIDDEN');
    return member;
  }
  /** The current member's grants, or none when they are not a member. */
  async permissions(
    context: TenantContext,
    tx: Pick<Prisma.TransactionClient, 'organizationMembership'> = this.database
      .client,
  ): Promise<PermissionKey[]> {
    const member = await tx.organizationMembership.findFirst({
      where: {
        id: context.membershipId,
        organizationId: context.organizationId,
        userId: context.userId,
      },
      include: { role: { include: roleGrantsInclude } },
    });
    return member ? roleAuthority(member.role).permissions : [];
  }
}
