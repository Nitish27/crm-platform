import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  LEAD_STATUS_LABELS,
  isOpenLeadStatus,
  type EditableLeadStatus,
  type LeadDisqualificationInput,
  type LeadView,
  type OpenLeadStatus,
} from '@crm/contracts';
import { toast } from '@crm/ui';
import { AuthApiError } from '../auth/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { updateLead } from '../crm/api';
import { refreshCrm } from '../crm/queries';
import { leadName } from './lead-format';
import { changeLeadStatuses } from './leads-api';

const UNDO_MS = 10_000;
type Target = { id: string; revision: number };
type Change = {
  leads: LeadView[];
  status: EditableLeadStatus;
  disqualification?: LeadDisqualificationInput;
};

/**
 * Moves leads between statuses and disqualifies them, with Undo for ten
 * seconds. One lead is saved on its own; several move together or not at all.
 */
export function useLeadStatus(context: CollaborationContext) {
  const client = useQueryClient();

  /** Saves one move and returns each changed lead with its new revision. */
  const send = async (
    targets: Target[],
    status: EditableLeadStatus,
    disqualification?: LeadDisqualificationInput,
  ): Promise<Target[]> => {
    const extra = disqualification ? { disqualification } : {};
    const [only] = targets;
    if (targets.length === 1 && only) {
      const { lead } = await updateLead(context, only.id, {
        revision: only.revision,
        status,
        ...extra,
      });
      return [{ id: lead.id, revision: lead.revision }];
    }
    await changeLeadStatuses(context, { leads: targets, status, ...extra });
    // Each moved lead's revision goes up by one.
    return targets.map(({ id, revision }) => ({ id, revision: revision + 1 }));
  };

  const failed = (leads: LeadView[], error: Error) => {
    const [only] = leads;
    if (error instanceof AuthApiError && error.code === 'CRM_RECORD_CONFLICT') {
      toast.error(
        leads.length === 1 && only
          ? `Not changed: someone else changed ${leadName(only)} first.`
          : 'Not changed: someone else changed one of these leads first.',
      );
    } else toast.error(error.message);
    void refreshCrm(client, context);
  };

  /** Puts each lead back where it was. A reopened lead is not disqualified again. */
  const undo = async (moved: { lead: LeadView; target: Target }[]) => {
    const groups = new Map<OpenLeadStatus, Target[]>();
    for (const { lead, target } of moved)
      if (isOpenLeadStatus(lead.status))
        groups.set(lead.status, [...(groups.get(lead.status) ?? []), target]);
    try {
      for (const [status, targets] of groups) await send(targets, status);
      toast.success('Undone');
    } catch (error) {
      failed(
        moved.map(({ lead }) => lead),
        error as Error,
      );
      return;
    }
    await refreshCrm(client, context);
  };

  const mutation = useMutation({
    mutationFn: async ({ leads, status, disqualification }: Change) => {
      const changing = leads.filter((lead) => lead.status !== status);
      if (!changing.length) return [];
      const targets = await send(
        changing.map(({ id, revision }) => ({ id, revision })),
        status,
        disqualification,
      );
      return changing.map((lead, index) => ({
        lead,
        target: targets[index] ?? { id: lead.id, revision: lead.revision },
      }));
    },
    onSuccess: (moved, { leads, status }) => {
      const [only] = leads;
      const who =
        leads.length === 1 && only ? leadName(only) : `${leads.length} leads`;
      const message =
        status === 'DISQUALIFIED'
          ? `${who} disqualified`
          : `${who} moved to ${LEAD_STATUS_LABELS[status]}`;
      // Undoing a reopen would need a reason again, so it is not offered.
      const undoable =
        moved.length > 0 &&
        moved.every(({ lead }) => isOpenLeadStatus(lead.status));
      toast.success(message, {
        duration: UNDO_MS,
        ...(undoable
          ? { action: { label: 'Undo', onClick: () => void undo(moved) } }
          : {}),
      });
      void refreshCrm(client, context);
    },
  });

  return {
    move(leads: LeadView[], to: OpenLeadStatus) {
      mutation.mutate(
        { leads, status: to },
        { onError: (error) => failed(leads, error) },
      );
    },
    async disqualify(leads: LeadView[], input: LeadDisqualificationInput) {
      try {
        await mutation.mutateAsync({
          leads,
          status: 'DISQUALIFIED',
          disqualification: input,
        });
      } catch (error) {
        if (
          error instanceof AuthApiError &&
          error.code === 'CRM_RECORD_CONFLICT'
        )
          failed(leads, error);
        throw error;
      }
    },
    pending: mutation.isPending,
  };
}
