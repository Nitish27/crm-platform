import type { LeadStatus } from '@crm/contracts';
import type {
  ActivityOutcome,
  ActivitySource,
  Prisma,
  RecordActivityKind,
} from '../generated/prisma/client.js';
import type { AuthorizationService } from '../authorization/authorization.service.js';
import type { CollaborationScope } from '../authorization/collaboration-transactions.js';
import { leadActor, moveLeadStatus } from './lead-transitions.js';

type Touch = {
  kind: RecordActivityKind;
  outcome: ActivityOutcome | null;
  source: ActivitySource;
};

/**
 * Where a logged call or meeting moves a lead: forward only, from New or
 * Attempting, and only for activities a member logged.
 */
export function statusAfterActivity(
  current: LeadStatus,
  activity: Touch,
): LeadStatus | null {
  if (activity.source !== 'MEMBER' || !activity.outcome) return null;
  if (activity.kind !== 'CALL' && activity.kind !== 'MEETING') return null;
  if (current !== 'NEW' && current !== 'ATTEMPTING') return null;
  const reached =
    (activity.kind === 'CALL' && activity.outcome === 'CONNECTED') ||
    (activity.kind === 'MEETING' && activity.outcome === 'HELD');
  if (reached) return 'CONNECTED';
  if (activity.outcome === 'WRONG_NUMBER') return null;
  return current === 'NEW' ? 'ATTEMPTING' : null;
}

/** Recomputes first touch without changing the lead's revision. */
export async function refreshLeadTouch(
  tx: Prisma.TransactionClient,
  organizationId: string,
  leadId: string,
): Promise<void> {
  const where = { organizationId_id: { organizationId, id: leadId } };
  const lead = await tx.lead.findUnique({
    where,
    select: { createdAt: true, firstTouchAt: true },
  });
  if (!lead) return;
  const earliest = await tx.recordActivity.aggregate({
    where: {
      organizationId,
      leadId,
      kind: { in: ['CALL', 'MEETING'] },
      source: 'MEMBER',
    },
    _min: { occurredAt: true },
  });
  const first = earliest._min.occurredAt;
  const firstTouchAt = first
    ? new Date(Math.max(first.getTime(), lead.createdAt.getTime()))
    : null;
  if (firstTouchAt?.getTime() !== lead.firstTouchAt?.getTime())
    await tx.lead.update({ where, data: { firstTouchAt } });
}

/**
 * Follows a call or meeting logged on a lead: refreshes first touch and, when
 * its outcome is new and the actor may update leads, moves the status forward.
 */
export async function applyActivityToLead(
  tx: Prisma.TransactionClient,
  authorization: Pick<AuthorizationService, 'permissions'>,
  scope: CollaborationScope,
  activity: Touch & { id: string; leadId: string | null },
  options: { move: boolean },
): Promise<void> {
  const { leadId } = activity;
  if (!leadId || (activity.kind !== 'CALL' && activity.kind !== 'MEETING'))
    return;
  const { organizationId } = scope.tenant;
  await refreshLeadTouch(tx, organizationId, leadId);
  if (!options.move) return;
  const lead = await tx.lead.findUnique({
    where: { organizationId_id: { organizationId, id: leadId } },
  });
  const to = lead && statusAfterActivity(lead.status, activity);
  if (!lead || !to) return;
  if (
    !(await authorization.permissions(scope.tenant, tx)).includes(
      'leads.update',
    )
  )
    return;
  await moveLeadStatus(tx, {
    organizationId,
    lead,
    to,
    cause: 'ACTIVITY',
    actor: await leadActor(tx, scope),
    activityId: activity.id,
  });
}
