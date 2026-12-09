import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  SessionService,
  type SessionContext,
} from '../auth/session.service.js';
import { lockAccount } from '../auth/auth-transactions.js';
import { hashToken } from '../auth/auth-crypto.js';
import { SESSION_IDLE_MS } from '../auth/auth-cookies.js';
import { AuthError } from '../auth/auth-error.js';
import { lockOrganization } from '../authorization/collaboration-transactions.js';
import {
  roleAuthority,
  roleGrantsInclude,
} from '../authorization/authorization.service.js';
import { canAssignRole } from '../authorization/permission-policy.js';
import { CollaborationError } from '../authorization/collaboration-error.js';
import { presentOrganization } from '../organizations/organizations.repository.js';
import { writeAudit } from '../audit/audit-writer.js';
import { reserveSeat } from '../billing/entitlements.js';
import { requireOpenWorkspace } from '../organizations/workspace-state.js';

@Injectable()
export class InvitationAcceptanceService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}
  private async valid(
    tx: Pick<
      Prisma.TransactionClient,
      'invitation' | 'user' | 'role' | 'organizationMembership' | 'organization'
    >,
    tokenHash: string,
    context: SessionContext,
  ) {
    const row = await tx.invitation.findUnique({
      where: { tokenHash },
    });
    if (!row || row.acceptedAt || row.revokedAt || row.expiresAt <= new Date())
      throw new CollaborationError('INVALID_INVITATION');
    const user = await tx.user.findUnique({
      where: { id: context.userId },
      select: { email: true, emailVerifiedAt: true },
    });
    if (!user?.emailVerifiedAt || row.email !== user.email)
      throw new CollaborationError('INVITATION_EMAIL_MISMATCH');
    // Independent relation branches must not issue parallel queries on the transaction's pg client.
    const role = await tx.role.findFirst({
      where: { id: row.roleId, organizationId: row.organizationId },
      include: roleGrantsInclude,
    });
    const sender = await tx.organizationMembership.findFirst({
      where: {
        id: row.inviterMembershipId,
        organizationId: row.organizationId,
      },
      include: { role: { include: roleGrantsInclude } },
    });
    const organization = await tx.organization.findUnique({
      where: { id: row.organizationId },
    });
    if (!role || !sender || !organization)
      throw new CollaborationError('INVALID_INVITATION');
    requireOpenWorkspace(organization.suspendedAt);
    const inviter = roleAuthority(sender.role);
    if (
      !inviter.permissions.includes('members.invite') ||
      !canAssignRole(inviter, roleAuthority(role))
    )
      throw new CollaborationError('INVALID_INVITATION');
    return { ...row, role, organization };
  }
  async inspect(context: SessionContext, token: string) {
    const row = await this.valid(
      this.database.client,
      hashToken(token),
      context,
    );
    return {
      name: row.organization.name,
      slug: row.organization.slug,
      role: row.role.name,
      expiresAt: row.expiresAt.toISOString(),
    };
  }
  async accept(context: SessionContext, token: string) {
    const tokenHash = hashToken(token);
    const seed = await this.database.client.invitation.findUnique({
      where: { tokenHash },
      select: { organizationId: true },
    });
    if (!seed) throw new CollaborationError('INVALID_INVITATION');
    return this.database.client.$transaction(async (tx) => {
      await lockAccount(tx, context.userId);
      await lockOrganization(tx, seed.organizationId);
      await this.sessions.assertActive(tx, context);
      const row = await this.valid(tx, tokenHash, context);
      const consumed = await tx.invitation.updateMany({
        where: {
          id: row.id,
          organizationId: seed.organizationId,
          tokenHash,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { acceptedAt: new Date() },
      });
      if (consumed.count !== 1)
        throw new CollaborationError('INVALID_INVITATION');
      const existing = await tx.organizationMembership.findFirst({
        where: { userId: context.userId, organizationId: seed.organizationId },
      });
      if (!existing) await reserveSeat(tx, seed.organizationId, false);
      const member =
        existing ??
        (await tx.organizationMembership.create({
          data: {
            organizationId: seed.organizationId,
            userId: context.userId,
            roleId: row.roleId,
          },
        }));
      const membershipRole = existing
        ? await tx.role.findFirst({
            where: { id: existing.roleId, organizationId: seed.organizationId },
          })
        : row.role;
      if (!membershipRole) throw new CollaborationError('INVALID_INVITATION');
      const now = new Date();
      const selected = await tx.session.updateMany({
        where: {
          id: context.id,
          userId: context.userId,
          revokedAt: null,
          expiresAt: { gt: now },
          lastSeenAt: { gt: new Date(now.getTime() - SESSION_IDLE_MS) },
        },
        data: { activeOrganizationId: seed.organizationId },
      });
      if (selected.count !== 1) throw new AuthError('AUTH_REQUIRED');
      await tx.mailDelivery.deleteMany({
        where: {
          organizationId: seed.organizationId,
          invitationId: row.id,
          sentAt: null,
        },
      });
      await writeAudit(tx, {
        organizationId: seed.organizationId,
        actorUserId: context.userId,
        action: 'invitation.accepted',
        resourceId: row.id,
        resourceLabel: 'Workspace invitation',
        metadata: { toRole: membershipRole.key },
      });
      return {
        organization: presentOrganization({
          ...member,
          organization: row.organization,
          role: membershipRole,
        }),
      };
    });
  }
}
