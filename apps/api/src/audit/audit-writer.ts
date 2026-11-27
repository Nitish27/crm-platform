import {
  AUDIT_ACTIONS,
  auditMetadataSchema,
  type AuditAction,
  type AuditMetadata,
} from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';

type AuditInput = {
  actorUserId: string;
  action: AuditAction;
  resourceId: string;
  resourceLabel: string;
  metadata?: AuditMetadata;
} & (
  | { organizationId: string; accountUserId?: never }
  | { accountUserId: string; organizationId?: never }
);
/** Append in the domain transaction; never accept a request body as event metadata. */
export async function writeAudit(
  tx: Prisma.TransactionClient,
  input: AuditInput,
) {
  const definition = AUDIT_ACTIONS[input.action];
  const workspace = typeof input.organizationId === 'string';
  const account = typeof input.accountUserId === 'string';
  if (
    workspace === account ||
    !definition ||
    definition.scope !== (workspace ? 'workspace' : 'account')
  )
    throw new Error('Audit scope does not match the action');
  const actor = await tx.user.findUnique({
    where: { id: input.actorUserId },
    select: { name: true },
  });
  if (!actor) throw new Error('Audit actor is unavailable');
  const metadata = auditMetadataSchema.parse(input.metadata ?? {});
  return tx.auditLog.create({
    data: {
      organizationId: workspace ? input.organizationId! : null,
      accountUserId: workspace ? null : input.accountUserId!,
      actorUserId: input.actorUserId,
      actorName: actor.name,
      action: input.action,
      resourceType: definition.resourceType,
      resourceId: input.resourceId,
      resourceLabel: input.resourceLabel.slice(0, 240),
      metadata,
    },
  });
}
