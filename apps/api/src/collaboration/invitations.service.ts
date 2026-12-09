import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { InvitationInput } from '@crm/contracts';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import {
  roleAuthority,
  roleGrantsInclude,
  type GrantedRole,
} from '../authorization/authorization.service.js';
import { canAssignRole } from '../authorization/permission-policy.js';
import { CollaborationError } from '../authorization/collaboration-error.js';
import { generateToken, hashToken } from '../auth/auth-crypto.js';
import { MailService } from '../mail/mail.service.js';
import { writeAudit } from '../audit/audit-writer.js';
import { reserveSeat } from '../billing/entitlements.js';

const LIFETIME_MS = 7 * 24 * 60 * 60_000;
@Injectable()
export class InvitationsService {
  constructor(
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}
  private async role(
    tx: Prisma.TransactionClient,
    organizationId: string,
    roleId: string,
    actorRole: GrantedRole,
  ) {
    const role = await tx.role.findFirst({
      where: { id: roleId, organizationId },
      include: roleGrantsInclude,
    });
    if (!role) throw new NotFoundException();
    if (!canAssignRole(roleAuthority(actorRole), roleAuthority(role)))
      throw new CollaborationError('ROLE_NOT_ASSIGNABLE');
    return role;
  }
  private async alreadyMember(
    tx: Prisma.TransactionClient,
    organizationId: string,
    email: string,
  ) {
    if (
      await tx.organizationMembership.findFirst({
        where: { organizationId, user: { email } },
        select: { id: true },
      })
    )
      throw new CollaborationError('ALREADY_MEMBER');
  }
  private async issue(
    tx: Prisma.TransactionClient,
    scope: CollaborationScope,
    invitation: { id: string; email: string },
    inviterMembershipId: string,
    roleId: string,
  ) {
    const token = generateToken();
    const tokenHash = hashToken(token);
    await tx.mailDelivery.deleteMany({
      where: {
        organizationId: scope.tenant.organizationId,
        invitationId: invitation.id,
        sentAt: null,
      },
    });
    await tx.invitation.updateMany({
      where: { id: invitation.id, organizationId: scope.tenant.organizationId },
      data: {
        inviterMembershipId,
        roleId,
        tokenHash,
        expiresAt: new Date(Date.now() + LIFETIME_MS),
        revokedAt: null,
        acceptedAt: null,
      },
    });
    const organization = await tx.organization.findUniqueOrThrow({
      where: { id: scope.tenant.organizationId },
      select: { name: true },
    });
    const link = new URL('/accept-invitation', this.config.WEB_ORIGIN);
    link.hash = `token=${token}`;
    await this.mail.queue(
      tx,
      scope.account.userId,
      'membership-invitation',
      {
        to: invitation.email,
        subject: 'Your CRM Platform workspace invitation',
        text: `You have been invited to ${organization.name}.\n\nSign in with this verified email address, review the workspace and role, and accept your invitation:\n\n${link.href}\n\nThis link expires in seven days. If you do not have an account, create one and verify your email first. You can reopen this invitation afterward.`,
      },
      {
        organizationId: scope.tenant.organizationId,
        invitationId: invitation.id,
        invitationTokenHash: tokenHash,
      },
    );
  }
  async create(scope: CollaborationScope, input: InvitationInput) {
    return this.transactions.run(scope, 'members.invite', async (tx, actor) => {
      const role = await this.role(
        tx,
        scope.tenant.organizationId,
        input.roleId,
        actor.role,
      );
      await this.alreadyMember(tx, scope.tenant.organizationId, input.email);
      const previous = await tx.invitation.findFirst({
        where: {
          organizationId: scope.tenant.organizationId,
          email: input.email,
        },
        include: { role: { include: roleGrantsInclude } },
      });
      if (
        previous &&
        !previous.acceptedAt &&
        !previous.revokedAt &&
        previous.expiresAt > new Date()
      )
        throw new CollaborationError('INVITATION_PENDING');
      if (
        previous &&
        !canAssignRole(roleAuthority(actor.role), roleAuthority(previous.role))
      )
        throw new CollaborationError('ROLE_NOT_ASSIGNABLE');
      await reserveSeat(tx, scope.tenant.organizationId, true);
      const invitation =
        previous ??
        (await tx.invitation.create({
          data: {
            organizationId: scope.tenant.organizationId,
            email: input.email,
            roleId: input.roleId,
            inviterMembershipId: actor.id,
            tokenHash: hashToken(generateToken()),
            expiresAt: new Date(Date.now() + LIFETIME_MS),
          },
        }));
      await this.issue(tx, scope, invitation, actor.id, input.roleId);
      await writeAudit(tx, {
        organizationId: scope.tenant.organizationId,
        actorUserId: scope.account.userId,
        action: 'invitation.created',
        resourceId: invitation.id,
        resourceLabel: 'Workspace invitation',
        metadata: { toRole: role.key },
      });
      return { ok: true as const };
    });
  }
  async resend(scope: CollaborationScope, id: string) {
    return this.transactions.run(scope, 'members.invite', async (tx, actor) => {
      const invitation = await tx.invitation.findFirst({
        where: { id, organizationId: scope.tenant.organizationId },
      });
      if (!invitation) throw new NotFoundException();
      const role = await this.role(
        tx,
        scope.tenant.organizationId,
        invitation.roleId,
        actor.role,
      );
      if (invitation.acceptedAt || invitation.revokedAt)
        throw new CollaborationError('INVITATION_CLOSED');
      await this.alreadyMember(
        tx,
        scope.tenant.organizationId,
        invitation.email,
      );
      if (invitation.expiresAt <= new Date())
        await reserveSeat(tx, scope.tenant.organizationId, true, invitation.id);
      await this.issue(tx, scope, invitation, actor.id, invitation.roleId);
      await writeAudit(tx, {
        organizationId: scope.tenant.organizationId,
        actorUserId: scope.account.userId,
        action: 'invitation.resent',
        resourceId: invitation.id,
        resourceLabel: 'Workspace invitation',
        metadata: { toRole: role.key },
      });
      return { ok: true as const };
    });
  }
  async revoke(scope: CollaborationScope, id: string) {
    return this.transactions.run(scope, 'members.invite', async (tx, actor) => {
      const invitation = await tx.invitation.findFirst({
        where: { id, organizationId: scope.tenant.organizationId },
      });
      if (!invitation) throw new NotFoundException();
      await this.role(
        tx,
        scope.tenant.organizationId,
        invitation.roleId,
        actor.role,
      );
      if (invitation.acceptedAt)
        throw new CollaborationError('INVITATION_CLOSED');
      const revoked = await tx.invitation.updateMany({
        where: {
          id,
          organizationId: scope.tenant.organizationId,
          acceptedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
      await tx.mailDelivery.deleteMany({
        where: {
          organizationId: scope.tenant.organizationId,
          invitationId: id,
          sentAt: null,
        },
      });
      if (revoked.count)
        await writeAudit(tx, {
          organizationId: scope.tenant.organizationId,
          actorUserId: scope.account.userId,
          action: 'invitation.revoked',
          resourceId: id,
          resourceLabel: 'Workspace invitation',
        });
      return { ok: true as const };
    });
  }
}
