import {
  roleAuthority,
  verifiedWorkspaceMember,
} from '../authorization/authorization.service.js';
import type { MailDelivery, Prisma } from '../generated/prisma/client.js';

export async function validContactDelivery(
  db: Prisma.TransactionClient,
  job: MailDelivery,
  recipient: string,
) {
  const { organizationId, crmContactId, crmMembershipId, userId } = job;
  if (!organizationId || !crmContactId || !crmMembershipId) return false;
  const actor = await verifiedWorkspaceMember(db, {
    organizationId,
    membershipId: crmMembershipId,
    userId,
  });
  const permissions = actor ? roleAuthority(actor.role).permissions : [];
  if (
    !permissions.includes('integrations.manage') ||
    !permissions.includes('contacts.read')
  )
    return false;
  const current = await db.contact.findUnique({
    where: { organizationId_id: { organizationId, id: crmContactId } },
    select: { email: true },
  });
  return current?.email === recipient;
}
