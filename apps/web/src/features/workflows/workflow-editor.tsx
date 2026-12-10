import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  DEAL_STAGE_LABELS,
  LEAD_STATUS_LABELS,
  MAX_WORKFLOW_DELAY_MINUTES,
  WORKFLOW_TRIGGER_LABELS,
  editableLeadStatusSchema,
  workflowInputSchema,
  type WorkflowInput,
  type WorkflowTrigger,
  type WorkflowView,
} from '@crm/contracts';
import { Button, Input, Label, StatusMessage, toast } from '@crm/ui';
import { AuthFeedback } from '../auth/auth-feedback';
import { AuthField } from '../auth/auth-field';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { WorkflowActions } from './workflow-actions';
import { taskAction, type ActionDraft } from './workflow-draft';
import { WorkflowLeadPicker } from './workflow-picker';
import { createWorkflow, editWorkflow } from './workflows-api';

type LeadStatus = NonNullable<
  Extract<WorkflowTrigger, { kind: 'LEAD_CREATED' }>['status']
>;
type DealStage = NonNullable<
  Extract<WorkflowTrigger, { kind: 'DEAL_MOVED' }>['stageKind']
>;

export function WorkflowEditor({
  context,
  original,
  draft,
  onSave,
  onCancel,
}: {
  context: CollaborationContext;
  original?: WorkflowView;
  draft?: WorkflowInput | undefined;
  onSave: (workflow: WorkflowView) => void;
  onCancel: () => void;
}) {
  const initial = (original ?? draft)?.definition;
  const [name, setName] = useState((original ?? draft)?.name ?? '');
  const [kind, setKind] = useState<WorkflowTrigger['kind']>(
    initial?.trigger.kind ?? 'LEAD_CREATED',
  );
  const [status, setStatus] = useState<LeadStatus | ''>(
    initial?.trigger.kind !== 'DEAL_MOVED'
      ? (initial?.trigger.status ?? '')
      : '',
  );
  const [stageKind, setStageKind] = useState<DealStage | ''>(
    initial?.trigger.kind === 'DEAL_MOVED'
      ? (initial.trigger.stageKind ?? '')
      : '',
  );
  const [at, setAt] = useState(
    initial?.trigger.kind === 'SCHEDULED'
      ? initial.trigger.at.slice(0, -1)
      : '',
  );
  const [leadId, setLeadId] = useState(
    initial?.trigger.kind === 'SCHEDULED' ? initial.trigger.leadId : '',
  );
  const [delayMinutes, setDelay] = useState(initial?.delayMinutes ?? 0);
  const [requireApproval, setApproval] = useState(
    initial?.requireApproval ?? false,
  );
  const [actions, setActions] = useState<ActionDraft[]>(() =>
    (initial?.actions ?? [taskAction()]).map((action) => ({
      id: crypto.randomUUID(),
      action,
    })),
  );
  const [validation, setValidation] = useState('');
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (input: WorkflowInput) =>
      original
        ? editWorkflow(context, original.id, {
            ...input,
            revision: original.revision,
          })
        : createWorkflow(context, input),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: async ({ workflow }) => {
      await refreshCrm(client, context);
      toast.success(original ? 'Workflow updated' : 'Workflow draft saved');
      onSave(workflow);
    },
  });
  return (
    <form
      className="workflow-editor"
      onSubmit={(event) => {
        event.preventDefault();
        let trigger: WorkflowTrigger;
        if (kind === 'DEAL_MOVED')
          trigger = { kind, stageKind: stageKind || null };
        else if (kind === 'SCHEDULED')
          trigger = {
            kind,
            leadId,
            at: at.length === 16 ? at + ':00Z' : at + 'Z',
            status: status || null,
          };
        else trigger = { kind, status: status || null };
        const input = workflowInputSchema.safeParse({
          name,
          definition: {
            trigger,
            delayMinutes,
            requireApproval,
            actions: actions.map(({ action }) => action),
          },
        });
        if (!input.success) {
          setValidation(
            input.error.issues[0]?.message ??
              'Check the workflow settings and actions.',
          );
          return;
        }
        setValidation('');
        save.mutate(input.data);
      }}
    >
      <fieldset className="workflow-editor-fields" disabled={save.isPending}>
        <AuthField
          id="workflow-name"
          label="Workflow name"
          required
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
        />
        <fieldset className="workflow-panel">
          <legend>Trigger</legend>
          <div className="workflow-field">
            <Label htmlFor="workflow-trigger">When to run</Label>
            <select
              id="workflow-trigger"
              className="ui-input"
              value={kind}
              onChange={(event) =>
                setKind(event.currentTarget.value as WorkflowTrigger['kind'])
              }
            >
              {Object.entries(WORKFLOW_TRIGGER_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          {kind === 'SCHEDULED' && (
            <>
              <AuthField
                id="workflow-scheduled-at"
                label="Run once at (UTC)"
                type="datetime-local"
                value={at}
                step="any"
                required
                onChange={(event) => setAt(event.currentTarget.value)}
              />
              <WorkflowLeadPicker
                id="workflow-scheduled-lead"
                context={context}
                value={leadId}
                onChange={setLeadId}
              />
            </>
          )}
        </fieldset>
        <fieldset className="workflow-panel">
          <legend>Condition</legend>
          <div className="workflow-field">
            {kind === 'DEAL_MOVED' ? (
              <>
                <Label htmlFor="workflow-stage">Destination stage type</Label>
                <select
                  id="workflow-stage"
                  className="ui-input"
                  value={stageKind}
                  onChange={(event) =>
                    setStageKind(event.currentTarget.value as DealStage | '')
                  }
                >
                  <option value="">Any stage type</option>
                  {Object.entries(DEAL_STAGE_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <>
                <Label htmlFor="workflow-status">Lead status</Label>
                <select
                  id="workflow-status"
                  className="ui-input"
                  value={status}
                  onChange={(event) =>
                    setStatus(event.currentTarget.value as LeadStatus | '')
                  }
                >
                  <option value="">Any status</option>
                  {editableLeadStatusSchema.options.map((option) => (
                    <option key={option} value={option}>
                      {LEAD_STATUS_LABELS[option]}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </fieldset>
        <fieldset className="workflow-panel">
          <legend>Timing and approval</legend>
          <AuthField
            id="workflow-delay"
            label="Delay in minutes"
            type="number"
            min={0}
            max={MAX_WORKFLOW_DELAY_MINUTES}
            required
            value={Number.isNaN(delayMinutes) ? '' : delayMinutes}
            onChange={(event) => setDelay(event.currentTarget.valueAsNumber)}
          />
          <label className="workflow-check">
            <Input
              type="checkbox"
              checked={requireApproval}
              onChange={(event) => setApproval(event.currentTarget.checked)}
            />
            Require approval before actions run
          </label>
        </fieldset>
        <WorkflowActions
          context={context}
          actions={actions}
          onChange={setActions}
          deals={kind === 'DEAL_MOVED'}
        />
      </fieldset>
      {original?.enabled && (
        <p className="workflow-note">
          Saving pauses this workflow and cancels its queued runs. Enable it
          again when the changes are ready.
        </p>
      )}
      {validation && (
        <StatusMessage tone="error" title="Check the workflow">
          {validation}
        </StatusMessage>
      )}
      <AuthFeedback error={save.error} />
      <div className="workflow-inline">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending
            ? 'Saving…'
            : original
              ? 'Save changes'
              : 'Save draft'}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={save.isPending}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
