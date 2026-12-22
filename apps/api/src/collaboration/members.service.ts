import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import {
  roleAuthority,
  roleGrantsInclude,
} from '../authorization/authorization.service.js';
import {
  canAssignRole,
  canManageRole,
} from '../authorization/permission-policy.js';
import { CollaborationError } from '../authorization/collaboration-error.js';
import { writeAudit } from '../audit/audit-writer.js';

@Injectable()
export class MembersService {
  constructor(
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
  ) {}
  private async target(
    tx: Prisma.TransactionClient,
    organizationId: string,
    id: string,
  ) {
    const member = await tx.organizationMembership.findFirst({
      where: { id, organizationId },
      include: { role: true },
    });
    if (!member) throw new NotFoundException();
    return member;
  }
  private async protectOwner(
    tx: Prisma.TransactionClient,
    organizationId: string,
    key: string,
  ) {
    if (
      key === 'OWNER' &&
      (await tx.organizationMembership.count({
        where: { organizationId, role: { key: 'OWNER' } },
      })) <= 1
    )
      throw new CollaborationError('LAST_OWNER');
  }
  async changeRole(scope: CollaborationScope, id: string, roleId: string) {
    return this.transactions.run(scope, 'members.update', async (tx, actor) => {
      const member = await this.target(tx, scope.tenant.organizationId, id);
      const role = await tx.role.findFirst({
        where: { id: roleId, organizationId: scope.tenant.organizationId },
        include: roleGrantsInclude,
      });
      if (!role) throw new NotFoundException();
      const authority = roleAuthority(actor.role);
      if (
        !canManageRole(authority, member.role.key) ||
        !canAssignRole(authority, roleAuthority(role))
      )
        throw new CollaborationError('ROLE_NOT_ASSIGNABLE');
      if (role.id !== member.roleId) {
        await this.protectOwner(
          tx,
          scope.tenant.organizationId,
          member.role.key,
        );
        await tx.organizationMembership.updateMany({
          where: {
            id,
            organizationId: scope.tenant.organizationId,
            userId: member.userId,
          },
          data: { roleId: role.id },
        });
        const person = await tx.user.findUniqueOrThrow({
          where: { id: member.userId },
          select: { name: true },
        });
        await writeAudit(tx, {
          organizationId: scope.tenant.organizationId,
          actorUserId: scope.account.userId,
          action: 'member.role_changed',
          resourceId: id,
          resourceLabel: person.name,
          metadata: { fromRole: member.role.key, toRole: role.key },
        });
      }
      return { ok: true as const };
    });
  }
  async remove(scope: CollaborationScope, id: string) {
    return this.transactions.run(scope, 'members.remove', async (tx, actor) => {
      const member = await this.target(tx, scope.tenant.organizationId, id);
      if (!canManageRole(roleAuthority(actor.role), member.role.key))
        throw new CollaborationError('ROLE_NOT_ASSIGNABLE');
      await this.protectOwner(tx, scope.tenant.organizationId, member.role.key);
      const person = await tx.user.findUniqueOrThrow({
        where: { id: member.userId },
        select: { name: true },
      });
      // Inviter references restrict deletion. Invalidating records also prevents link reuse.
      await tx.invitation.deleteMany({
        where: {
          organizationId: scope.tenant.organizationId,
          inviterMembershipId: id,
        },
      });
      const assignments = {
        organizationId: scope.tenant.organizationId,
        ownerMembershipId: id,
      };
      const cleared = { ownerMembershipId: null, revision: { increment: 1 } };
      await tx.recordActivity.updateMany({
        where: {
          organizationId: scope.tenant.organizationId,
          assigneeMembershipId: id,
        },
        data: { assigneeMembershipId: null, revision: { increment: 1 } },
      });
      // Their entries keep the name they had when they left, without a link.
      await tx.recordActivity.updateMany({
        where: {
          organizationId: scope.tenant.organizationId,
          authorMembershipId: id,
        },
        data: {
          authorMembershipId: null,
          authorName: person.name.slice(0, 100),
        },
      });
      await tx.leadStatusChange.updateMany({
        where: {
          organizationId: scope.tenant.organizationId,
          actorMembershipId: id,
        },
        data: { actorMembershipId: null },
      });
      await tx.deal.updateMany({ where: assignments, data: cleared });
      await tx.lead.updateMany({ where: assignments, data: cleared });
      await tx.contact.updateMany({ where: assignments, data: cleared });
      await tx.company.updateMany({ where: assignments, data: cleared });
      await tx.organizationMembership.deleteMany({
        where: {
          id,
          organizationId: scope.tenant.organizationId,
          userId: member.userId,
        },
      });
      await tx.session.updateMany({
        where: {
          userId: member.userId,
          activeOrganizationId: scope.tenant.organizationId,
        },
        data: { activeOrganizationId: null },
      });
      await writeAudit(tx, {
        organizationId: scope.tenant.organizationId,
        actorUserId: scope.account.userId,
        action: 'member.removed',
        resourceId: id,
        resourceLabel: person.name,
        metadata: { fromRole: member.role.key },
      });
      return { ok: true as const };
    });
  }
}
