import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, DialogClose, Label } from '@crm/ui';
import {
  ACTIVITY_LABELS,
  activityInputSchema,
  activityUpdateSchema,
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

type EditableKind = 'NOTE' | 'TASK' | 'TAG';

export function ActivityForm({
  context,
  record,
  kind,
  activity,
  initial,
  close,
  returnFocus,
}: {
  context: CollaborationContext;
  record: ActivityRecord;
  kind: EditableKind;
  activity?: ActivityView | undefined;
  initial?: { title: string; body: string };
  close: () => void;
  returnFocus: string;
}) {
  const client = useQueryClient();
  const [revision] = useState(activity?.revision);
  const [title, setTitle] = useState(activity?.title ?? initial?.title ?? '');
  const [body, setBody] = useState(activity?.body ?? initial?.body ?? '');
  const [dueDate, setDueDate] = useState(activity?.dueDate ?? '');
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
            ...(kind === 'TASK' ? { dueDate: dueDate || null } : {}),
          };
          const result =
            revision === undefined
              ? activityInputSchema.safeParse({ ...fields, record })
              : activityUpdateSchema.safeParse({ ...fields, revision });
          if (!result.success) {
            setValidation(
              result.error.issues[0]?.message ?? 'Check the activity fields.',
            );
            return;
          }
          setValidation('');
          action.mutate(result.data, { onSuccess: close });
        }}
      >
        <AuthField
          id="activity-title"
          label={kind === 'TAG' ? 'Tag' : 'Title'}
          value={title}
          maxLength={kind === 'TAG' ? 40 : 140}
          onChange={(event) => setTitle(event.target.value)}
        />
        {kind !== 'TAG' && (
          <div className="crm-filter-field">
            <Label htmlFor="activity-body">
              {kind === 'NOTE' ? 'Note' : 'Details (optional)'}
            </Label>
            <textarea
              id="activity-body"
              className="ui-input activity-textarea"
              value={body}
              maxLength={8000}
              rows={4}
              onChange={(event) => setBody(event.target.value)}
            />
          </div>
        )}
        {kind === 'TASK' && (
          <>
            <AuthField
              id="activity-due"
              label="Due date"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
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
