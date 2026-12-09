import type { MailDelivery, Prisma } from '../generated/prisma/client.js';
import {
  roleAuthority,
  roleGrantsInclude,
} from '../authorization/authorization.service.js';
import { canAssignRole } from '../authorization/permission-policy.js';

export async function validInvitationDelivery(
  database: Pick<Prisma.TransactionClient, 'invitation'>,
  job: MailDelivery,
): Promise<boolean> {
  if (!job.invitationId)
    return (
      job.kind !== 'membership-invitation' &&
      job.organizationId === null &&
      job.invitationTokenHash === null
    );
  const invitation = await database.invitation.findFirst({
    where: {
      id: job.invitationId,
      organizationId: job.organizationId!,
      tokenHash: job.invitationTokenHash!,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      inviter: { userId: job.userId },
    },
    include: {
      role: { include: roleGrantsInclude },
      inviter: { include: { role: { include: roleGrantsInclude } } },
    },
  });
  if (!invitation) return false;
  const actor = roleAuthority(invitation.inviter.role);
  return (
    actor.permissions.includes('members.invite') &&
    canAssignRole(actor, roleAuthority(invitation.role))
  );
}
