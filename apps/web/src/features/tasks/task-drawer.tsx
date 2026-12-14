import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  DateField,
  Dialog,
  DialogClose,
  DialogDescription,
  DialogTitle,
  SelectField,
  SheetContent,
  TextareaField,
  TextField,
  toast,
} from '@crm/ui';
import {
  OPEN_TASK_STATUSES,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  activityInputSchema,
  openTaskStatusSchema,
  taskPrioritySchema,
  type ActivityInput,
  type ActivityRecord,
  type TaskPriority,
} from '@crm/contracts';
import { createActivity } from '../activities/api';
import { RecordPicker } from '../activities/record-picker';
import { authSessionOptions } from '../auth/api';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { refreshCrm } from '../crm/queries';
import { AssigneeField } from './assignee-field';
import type { TaskPatch } from './task-groups';

/** The fields that can be wrong, from top to bottom. */
const fields = ['title', 'record', 'dueDate', 'body'];

/** Adds a task beside the board. Only its fields scroll. */
export function TaskDrawer({
  context,
  today,
  start = {},
  returnFocus,
  close,
  openTask,
}: {
  context: CollaborationContext;
  /** Today in the workspace time zone, if it is known yet. */
  today: string | undefined;
  /** What the column it was opened from stands for. */
  start?: TaskPatch | undefined;
  returnFocus: string;
  close: () => void;
  openTask: (id: string) => void;
}) {
  const client = useQueryClient();
  const { membershipId, permissions } = context.access;
  const { data: account } = useQuery(authSessionOptions);
  const [title, setTitle] = useState('');
  const [record, setRecord] = useState<ActivityRecord | null>(null);
  const [status, setStatus] = useState(
    openTaskStatusSchema.catch('TODO').parse(start.status),
  );
  const [priority, setPriority] = useState<TaskPriority>('NORMAL');
  const [dueDate, setDueDate] = useState(
    (start.dueDate === undefined ? today : start.dueDate) ?? '',
  );
  const [assignee, setAssignee] = useState(
    start.assignee === undefined
      ? { id: membershipId, name: account?.user?.name ?? '' }
      : start.assignee,
  );
  const [body, setBody] = useState('');
  const [checked, setChecked] = useState(false);
  const action = useMutation({
    mutationFn: (input: ActivityInput) => createActivity(context, input),
  });

  const input = activityInputSchema.safeParse({
    kind: 'TASK',
    title,
    record,
    status,
    priority,
    dueDate: dueDate || null,
    body,
    // The API assigns a new task to its author, which needs no permission.
    ...(assignee?.id === membershipId
      ? {}
      : { assigneeMembershipId: assignee?.id ?? null }),
  });
  const problem = (field: string) =>
    checked && !input.success
      ? input.error.issues.find(({ path }) => path[0] === field)?.message
      : undefined;
  const started = Boolean(title.trim() || body.trim() || record);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (action.isPending) return;
    setChecked(true);
    if (!input.success) {
      const wrong = input.error.issues.map(({ path }) => path[0]);
      const first = fields.find((field) => wrong.includes(field));
      document.getElementById(`new-task-${first}`)?.focus();
      return;
    }
    action.mutate(input.data, {
      onSuccess: ({ activity }) => {
        toast.success('Task added', {
          description: activity.title,
          action: { label: 'Open', onClick: () => openTask(activity.id) },
        });
        close();
        void refreshCrm(client, context);
      },
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !action.isPending && close()}>
      <SheetContent
        side="right"
        closeLabel="Close"
        onInteractOutside={(event) => {
          if (started) event.preventDefault();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          (
            document.getElementById(returnFocus) ??
            document.querySelector<HTMLElement>('#main h1')
          )?.focus();
        }}
      >
        <header className="ui-sheet-header">
          <DialogTitle>Add task</DialogTitle>
          <DialogDescription>
            Plan a follow-up on a lead, contact, company or deal.
          </DialogDescription>
        </header>
        <form className="ui-sheet-form" noValidate onSubmit={submit}>
          <div className="ui-sheet-body task-fields">
            <TextField
              id="new-task-title"
              label="Title"
              autoFocus
              maxLength={140}
              value={title}
              error={problem('title')}
              onChange={(event) => setTitle(event.target.value)}
            />
            <RecordPicker
              context={context}
              id="new-task-record"
              error={
                problem('record') && 'Choose the record this task is about.'
              }
              onChange={setRecord}
            />
            <div className="task-field-pairs">
              <SelectField
                label="Status"
                value={status}
                options={OPEN_TASK_STATUSES.map((value) => ({
                  value,
                  label: TASK_STATUS_LABELS[value],
                }))}
                onValueChange={(value) =>
                  setStatus(openTaskStatusSchema.parse(value))
                }
              />
              <SelectField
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
              <DateField
                id="new-task-dueDate"
                label="Due date"
                value={dueDate}
                error={problem('dueDate')}
                onChange={(event) => setDueDate(event.target.value)}
              />
              {permissions.includes('members.read') && (
                <AssigneeField
                  context={context}
                  value={assignee}
                  onChange={setAssignee}
                />
              )}
            </div>
            <TextareaField
              id="new-task-body"
              label="Details"
              optional
              rows={5}
              maxLength={8000}
              value={body}
              error={problem('body')}
              onChange={(event) => setBody(event.target.value)}
            />
          </div>
          <footer className="ui-sheet-footer">
            <AuthFeedback error={action.error} />
            <Button type="submit" disabled={action.isPending}>
              {action.isPending ? 'Adding…' : 'Add task'}
            </Button>
            <DialogClose asChild>
              <Button variant="secondary" disabled={action.isPending}>
                Cancel
              </Button>
            </DialogClose>
          </footer>
        </form>
      </SheetContent>
    </Dialog>
  );
}
