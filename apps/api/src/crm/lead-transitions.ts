import {
  MAX_LEAD_REOPEN_DAYS,
  type CrmErrorCode,
  type LeadDisqualificationInput,
  type LeadStatus,
} from '@crm/contracts';
import type { Lead, Prisma } from '../generated/prisma/client.js';
import type { CollaborationScope } from '../authorization/collaboration-transactions.js';
import { AuthError } from '../auth/auth-error.js';
import { SafeProblem } from '../common/safe-problem.js';
import { writeAudit } from '../audit/audit-writer.js';
import { enqueueWorkflows } from '../workflows/workflow-events.js';
import { workspaceDay } from '../activities/workspace-day.js';
import { requireOpenLead } from './lead-lifecycle.js';

/** The member a status move is recorded against. */
export type LeadActor = { membershipId: string; userId: string; name: string };
export type LeadDisqualification = {
  reasonId: string;
  note: string;
  reopenOn: Date | null;
};
type MoveCause = 'MEMBER' | 'ACTIVITY' | 'REOPEN' | 'CONVERSION';

export async function leadActor(
  tx: Prisma.TransactionClient,
  scope: CollaborationScope,
): Promise<LeadActor> {
  const user = await tx.user.findUniqueOrThrow({
    where: { id: scope.account.userId },
    select: { name: true },
  });
  return {
    membershipId: scope.tenant.membershipId,
    userId: scope.account.userId,
    name: user.name.slice(0, 100),
  };
}

export function leadDisqualification(
  input: LeadDisqualificationInput,
): LeadDisqualification {
  return {
    reasonId: input.reasonId,
    note: input.note,
    reopenOn: input.reopenOn
      ? new Date(`${input.reopenOn}T00:00:00.000Z`)
      : null,
  };
}

/**
 * The columns a disqualification sets, after checking the reason is current
 * in this workspace and the reopen date is from today to two years ahead.
 */
export async function disqualificationColumns(
  tx: Prisma.TransactionClient,
  organizationId: string,
  disqualification: LeadDisqualification,
) {
  const reason = await tx.leadDisqualifyReason.findFirst({
    where: { organizationId, id: disqualification.reasonId, archivedAt: null },
    select: { id: true },
  });
  if (!reason)
    throw new SafeProblem<CrmErrorCode>(
      'LEAD_REASON_UNAVAILABLE',
      409,
      'Choose a reason from the current list.',
    );
  const { reopenOn } = disqualification;
  if (reopenOn) {
    const today = (await workspaceDay(tx, organizationId)).date;
    const latest = new Date(today);
    latest.setUTCDate(latest.getUTCDate() + MAX_LEAD_REOPEN_DAYS);
    if (reopenOn < today || reopenOn > latest)
      throw new AuthError('INVALID_INPUT', {
        disqualification: 'Choose a reopen date from today to two years ahead.',
      });
  }
  return {
    disqualifyReasonId: reason.id,
    disqualifyNote: disqualification.note,
    reopenOn,
  };
}

/**
 * The only writer of status changes. Saves the move with any other changes in
 * one revision, records it in the history, and starts "Lead status changed"
 * workflows. Conversion keeps its own audit entry.
 */
export async function moveLeadStatus(
  tx: Prisma.TransactionClient,
  input: {
    organizationId: string;
    lead: Lead;
    to: LeadStatus;
    cause: MoveCause;
    actor: LeadActor | null;
    disqualification?: LeadDisqualification | undefined;
    activityId?: string | undefined;
    reopened?: boolean | undefined;
    changes?: Prisma.LeadUncheckedUpdateInput | undefined;
  },
): Promise<Lead> {
  const { organizationId, lead, to, actor } = input;
  requireOpenLead(lead.status);
  if (lead.status === to) throw new Error('A status move needs a new status');
  if (to === 'DISQUALIFIED' && !input.disqualification)
    throw new AuthError('INVALID_INPUT', {
      disqualification: 'Choose a reason.',
    });
  const disqualified =
    to === 'DISQUALIFIED'
      ? await disqualificationColumns(
          tx,
          organizationId,
          input.disqualification!,
        )
      : { disqualifyReasonId: null, disqualifyNote: '', reopenOn: null };
  const now = new Date();
  const row = await tx.lead.update({
    where: { organizationId_id: { organizationId, id: lead.id } },
    data: {
      ...input.changes,
      ...disqualified,
      status: to,
      statusChangedAt: now,
      revision: { increment: 1 },
      ...(input.reopened ? { reopenCount: { increment: 1 } } : {}),
    },
  });
  await tx.leadStatusChange.create({
    data: {
      organizationId,
      leadId: lead.id,
      fromStatus: lead.status,
      toStatus: to,
      cause: input.cause,
      actorMembershipId: actor?.membershipId ?? null,
      actorName: actor?.name ?? null,
      reasonId: disqualified.disqualifyReasonId,
      activityId: input.activityId ?? null,
      createdAt: now,
    },
  });
  if (actor && input.cause !== 'CONVERSION')
    await writeAudit(tx, {
      organizationId,
      actorUserId: actor.userId,
      action: 'lead.status_changed',
      resourceId: lead.id,
      resourceLabel: 'Lead record',
    });
  if (to !== 'CONVERTED')
    await enqueueWorkflows(tx, organizationId, row, {
      kind: 'LEAD_STATUS_CHANGED',
      status: to,
    });
  return row;
}

/** Starts a lead's history with the status it was created in. */
export async function recordLeadCreated(
  tx: Prisma.TransactionClient,
  organizationId: string,
  lead: Pick<Lead, 'id' | 'status'>,
  actor: LeadActor | null,
): Promise<void> {
  await tx.leadStatusChange.create({
    data: {
      organizationId,
      leadId: lead.id,
      fromStatus: null,
      toStatus: lead.status,
      cause: 'CREATED',
      actorMembershipId: actor?.membershipId ?? null,
      actorName: actor?.name ?? null,
    },
  });
}
