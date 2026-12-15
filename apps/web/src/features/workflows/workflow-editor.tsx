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
import {
  Button,
  CheckboxField,
  DateField,
  SelectField,
  StatusMessage,
  toast,
} from '@crm/ui';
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
          <SelectField
            label="When to run"
            id="workflow-trigger"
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
          </SelectField>
          {kind === 'SCHEDULED' && (
            <>
              <DateField
                id="workflow-scheduled-at"
                label="Run once at (UTC)"
                time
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
          {kind === 'DEAL_MOVED' ? (
            <SelectField
              label="Destination stage type"
              id="workflow-stage"
              value={stageKind}
              placeholder="Any stage type"
              options={Object.entries(DEAL_STAGE_LABELS).map(
                ([value, label]) => ({ value, label }),
              )}
              onValueChange={(value) => setStageKind(value as DealStage | '')}
            />
          ) : (
            <SelectField
              label="Lead status"
              id="workflow-status"
              value={status}
              placeholder="Any status"
              options={editableLeadStatusSchema.options.map((value) => ({
                value,
                label: LEAD_STATUS_LABELS[value],
              }))}
              onValueChange={(value) => setStatus(value as LeadStatus | '')}
            />
          )}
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
          <CheckboxField
            label="Require approval before actions run"
            checked={requireApproval}
            onCheckedChange={setApproval}
          />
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
