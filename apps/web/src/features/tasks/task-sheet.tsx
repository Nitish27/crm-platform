import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  Button,
  DateField,
  Dialog,
  DialogDescription,
  DialogTitle,
  SelectField,
  SheetContent,
  Skeleton,
} from '@crm/ui';
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  taskPrioritySchema,
  taskStatusSchema,
  type ActivityView,
} from '@crm/contracts';
import { currentData } from '../../app/current-data';
import { amountFormat } from '../dashboard/dashboard-format';
import { recordKinds } from '../directory/record-kinds';
import { recordTarget } from '../directory/record-target';
import { AssigneeField } from './assignee-field';
import { taskOptions } from './tasks-api';
import { taskButtonId } from './use-task-actions';
import { useTaskBoard } from './use-task-board';

/** One task beside the board. Each field saves as soon as it changes. */
export function TaskSheet({
  id,
  close,
  edit,
  remove,
}: {
  id: string;
  close: () => void;
  edit: (task: ActivityView) => void;
  remove: (task: ActivityView) => void;
}) {
  const { context, pending, canWrite, change } = useTaskBoard();
  const query = useQuery(taskOptions(context, id));
  const saved = currentData(query)?.activity;
  const task = pending[id]?.task ?? saved;
  const saving = pending[id]?.saving ?? false;
  const done = task?.status === 'DONE';
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <SheetContent
        side="right"
        closeLabel="Close task"
        className="task-sheet"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          (
            document.getElementById(taskButtonId(id)) ??
            document.querySelector<HTMLElement>('#main h1')
          )?.focus();
        }}
      >
        <header className="ui-sheet-header">
          <DialogTitle>
            {task?.kind === 'TASK'
              ? task.title
              : query.isPending
                ? 'Loading task'
                : 'Task unavailable'}
          </DialogTitle>
          <DialogDescription>
            {task?.kind === 'TASK'
              ? `${recordKinds[task.record.kind].title}: ${task.record.name}`
              : query.isPending
                ? 'One moment.'
                : (query.error?.message ?? 'It may have been removed.')}
          </DialogDescription>
        </header>
        <div className="ui-sheet-body">
          {task?.kind === 'TASK' ? (
            <TaskFields key={task.id} task={task} saving={saving} />
          ) : (
            query.isPending && <Skeleton className="task-loading" />
          )}
        </div>
        {task?.kind === 'TASK' && canWrite && (
          <footer className="ui-sheet-footer">
            <Button
              disabled={saving}
              onClick={() =>
                done
                  ? change(task, { completed: false }, 'Task reopened')
                  : change(task, { status: 'DONE' }, 'Task completed')
              }
            >
              {done ? 'Reopen task' : 'Complete task'}
            </Button>
            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => edit(task)}
            >
              Edit task
            </Button>
            {context.access.permissions.includes('activities.delete') && (
              <Button
                variant="ghost"
                disabled={saving}
                onClick={() => remove(task)}
              >
                Remove task
              </Button>
            )}
          </footer>
        )}
      </SheetContent>
    </Dialog>
  );
}

function TaskFields({ task, saving }: { task: ActivityView; saving: boolean }) {
  const { context, canWrite, seesPeople, change, format } = useTaskBoard();
  const { deal, kind } = task.record;
  const locked = !canWrite || saving;
  return (
    <div className="task-fields">
      <div className="task-field-pairs">
        <SelectField
          label="Status"
          disabled={locked}
          value={task.status ?? 'TODO'}
          options={taskStatusSchema.options.map((value) => ({
            value,
            label: TASK_STATUS_LABELS[value],
          }))}
          onValueChange={(value) => {
            const status = taskStatusSchema.parse(value);
            change(task, { status }, `Moved to ${TASK_STATUS_LABELS[status]}`);
          }}
        />
        <SelectField
          label="Priority"
          disabled={locked}
          value={task.priority ?? 'NORMAL'}
          options={taskPrioritySchema.options.map((value) => ({
            value,
            label: TASK_PRIORITY_LABELS[value],
          }))}
          onValueChange={(value) =>
            change(
              task,
              { priority: taskPrioritySchema.parse(value) },
              'Priority changed',
            )
          }
        />
        <DueField key={task.dueDate} task={task} locked={locked} />
        {seesPeople && (
          <AssigneeField
            context={context}
            value={task.assignee}
            disabled={locked}
            onChange={(assignee) =>
              change(
                task,
                { assignee },
                assignee ? `Assigned to ${assignee.name}` : 'Assignee removed',
              )
            }
          />
        )}
      </div>
      <section aria-label="Record" className="task-sheet-record">
        <span>{recordKinds[kind].title}</span>
        <Link {...recordTarget(task.record)}>{task.record.name}</Link>
        {deal && (
          <p>
            {deal.amount
              ? amountFormat(format.locale, deal.currency).full(deal.amount)
              : 'No value'}
            , {deal.stage}
          </p>
        )}
      </section>
      <section aria-labelledby="task-details">
        <h3 id="task-details">Details</h3>
        <p className="task-sheet-body">{task.body || 'No details yet.'}</p>
      </section>
      <p className="task-note">
        {task.completedAt
          ? `Completed ${format.date(task.completedAt)}`
          : `Added ${format.date(task.createdAt)}`}
        .
      </p>
    </div>
  );
}

/** Typing a date passes through other valid dates, so it saves on request. */
function DueField({ task, locked }: { task: ActivityView; locked: boolean }) {
  const { change } = useTaskBoard();
  const [draft, setDraft] = useState(task.dueDate ?? '');
  const changed = draft !== (task.dueDate ?? '');
  return (
    <div>
      <DateField
        label="Due date"
        disabled={locked}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      {changed && (
        <Button
          size="sm"
          variant="secondary"
          disabled={locked}
          onClick={() =>
            change(
              task,
              { dueDate: draft || null },
              draft ? 'Due date changed' : 'Due date removed',
            )
          }
        >
          {draft ? 'Save date' : 'Remove date'}
        </Button>
      )}
    </div>
  );
}
