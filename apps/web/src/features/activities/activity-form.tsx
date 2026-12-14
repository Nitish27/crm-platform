import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  DateField,
  DialogClose,
  SelectField,
  TextareaField,
} from '@crm/ui';
import {
  ACTIVITY_LABELS,
  TASK_PRIORITY_LABELS,
  activityInputSchema,
  activityUpdateSchema,
  taskPrioritySchema,
  type ActivityInput,
  type ActivityRecord,
  type ActivityUpdate,
  type ActivityView,
} from '@crm/contracts';
import { AuthField } from '../auth/auth-field';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from '../crm/crm-dialog';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { createActivity, updateActivity } from './api';
import { RecordPicker } from './record-picker';

type EditableKind = 'NOTE' | 'TASK' | 'TAG';

export function ActivityForm({
  context,
  record,
  kind,
  activity,
  initial,
  close,
  returnFocus,
  onAdded,
}: {
  context: CollaborationContext;
  /** Leave out to let the person choose the record. */
  record?: ActivityRecord;
  kind: EditableKind;
  activity?: ActivityView | undefined;
  initial?: { title: string; body: string };
  close: () => void;
  returnFocus: string;
  /** Runs after a new activity is saved. */
  onAdded?: (record: ActivityRecord) => void;
}) {
  const client = useQueryClient();
  const [revision] = useState(activity?.revision);
  const [title, setTitle] = useState(activity?.title ?? initial?.title ?? '');
  const [body, setBody] = useState(activity?.body ?? initial?.body ?? '');
  const [dueDate, setDueDate] = useState(activity?.dueDate ?? '');
  const [priority, setPriority] = useState(activity?.priority ?? 'NORMAL');
  const [chosen, setChosen] = useState<ActivityRecord | null>(null);
  const target = record ?? chosen;
  const [validation, setValidation] = useState('');
  const action = useMutation({
    mutationFn: (input: ActivityInput | ActivityUpdate) =>
      activity && 'revision' in input
        ? updateActivity(context, activity.id, input)
        : createActivity(context, input as ActivityInput),
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => refreshAfterConflict(client, context, error),
  });

  const label = ACTIVITY_LABELS[kind].toLowerCase();
  return (
    <CrmDialog
      title={activity ? 'Edit ' + label : 'Add ' + label}
      description={
        kind === 'TASK'
          ? 'Set a follow-up and an optional due date.'
          : kind === 'NOTE'
            ? 'Record context for this workspace.'
            : 'Label this record with up to 40 characters.'
      }
      pending={action.isPending}
      returnFocus={returnFocus}
      close={close}
    >
      <form
        className="auth-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const fields = {
            kind,
            title,
            ...(kind !== 'TAG' ? { body } : {}),
            ...(kind === 'TASK' ? { dueDate: dueDate || null, priority } : {}),
          };
          if (!target) {
            setValidation('Choose the record this task is about.');
            return;
          }
          const result =
            revision === undefined
              ? activityInputSchema.safeParse({ ...fields, record: target })
              : activityUpdateSchema.safeParse({ ...fields, revision });
          if (!result.success) {
            setValidation(
              result.error.issues[0]?.message ?? 'Check the activity fields.',
            );
            return;
          }
          setValidation('');
          action.mutate(result.data, {
            onSuccess: () => {
              close();
              if (!activity) onAdded?.(target);
            },
          });
        }}
      >
        <AuthField
          id="activity-title"
          label={kind === 'TAG' ? 'Tag' : 'Title'}
          value={title}
          maxLength={kind === 'TAG' ? 40 : 140}
          onChange={(event) => setTitle(event.target.value)}
        />
        {!record && <RecordPicker context={context} onChange={setChosen} />}
        {kind !== 'TAG' && (
          <TextareaField
            label={kind === 'NOTE' ? 'Note' : 'Details (optional)'}
            id="activity-body"
            value={body}
            maxLength={8000}
            rows={4}
            onChange={(event) => setBody(event.target.value)}
          />
        )}
        {kind === 'TASK' && (
          <>
            <DateField
              id="activity-due"
              label="Due date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
            <SelectField
              id="activity-priority"
              label="Priority"
              value={priority}
              options={taskPrioritySchema.options.map((value) => ({
                value,
                label: TASK_PRIORITY_LABELS[value],
              }))}
              onValueChange={(value) =>
                setPriority(taskPrioritySchema.parse(value))
              }
            />
            {!activity && (
              <p className="activity-meta">New tasks are assigned to you.</p>
            )}
          </>
        )}
        {validation && <p role="alert">{validation}</p>}
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={action.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={action.isPending}>
            {action.isPending
              ? 'Saving…'
              : activity
                ? 'Save changes'
                : 'Add ' + label}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}
