import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Checkbox, toast } from '@crm/ui';
import type { ActivityView, Today } from '@crm/contracts';
import { updateActivity } from '../activities/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { DirectoryRecordLink } from '../directory/record-link';
import { useRegionalFormat } from '../settings/use-regional-format';
import { HomeSection } from './home-section';

const headingId = 'home-tasks';

export function HomeTasks({
  context,
  tasks,
  date,
}: {
  context: CollaborationContext;
  tasks: NonNullable<Today['tasks']>;
  date: string;
}) {
  const groups = [
    {
      title: 'Overdue',
      items: tasks.items.filter(({ dueDate }) => dueDate! < date),
    },
    {
      title: 'Today',
      items: tasks.items.filter(({ dueDate }) => dueDate === date),
    },
  ].filter(({ items }) => items.length);
  const more = tasks.overdueCount + tasks.todayCount - tasks.items.length;
  return (
    <HomeSection
      id={headingId}
      title="Your tasks"
      link={<Link to="/tasks">All tasks</Link>}
    >
      {groups.map(({ title, items }) => (
        <div key={title}>
          <h3
            className="home-task-group"
            data-overdue={title === 'Overdue'}
            id={`home-tasks-${title}`}
          >
            {title}
          </h3>
          <ul className="home-tasks" aria-labelledby={`home-tasks-${title}`}>
            {items.map((task) => (
              <HomeTask
                key={task.id}
                context={context}
                task={task}
                overdue={title === 'Overdue'}
              />
            ))}
          </ul>
        </div>
      ))}
      {!groups.length && (
        <p className="home-empty">You have no tasks due today or earlier.</p>
      )}
      {more > 0 && (
        <Link className="home-more" to="/tasks">
          Show {more} more
        </Link>
      )}
    </HomeSection>
  );
}

function HomeTask({
  context,
  task,
  overdue,
}: {
  context: CollaborationContext;
  task: ActivityView;
  overdue: boolean;
}) {
  const client = useQueryClient();
  const format = useRegionalFormat();
  const failed = (error: Error) => {
    toast.error('The task was not changed', { description: error.message });
    return refreshAfterConflict(client, context, error);
  };
  const change = useMutation({
    mutationFn: ({
      completed,
      revision,
    }: {
      completed: boolean;
      revision: number;
    }) =>
      updateActivity(context, task.id, { kind: 'TASK', revision, completed }),
    onSuccess: async ({ activity }, { completed }) => {
      if (completed)
        toast.success('Task completed', {
          description: task.title,
          action: {
            label: 'Undo',
            onClick: () =>
              void updateActivity(context, task.id, {
                kind: 'TASK',
                revision: activity.revision,
                completed: false,
              }).then(() => refreshCrm(client, context), failed),
          },
        });
      await refreshCrm(client, context);
      // The finished row is gone, so keep keyboard users in this list.
      if (document.activeElement === document.body)
        document.getElementById(headingId)?.focus();
    },
    onError: failed,
  });
  const done = change.isPending || change.isSuccess;
  const inputId = `home-task-${task.id}`;
  const canWrite = context.access.permissions.includes('activities.write');
  return (
    <li data-done={done}>
      {canWrite && (
        <Checkbox
          id={inputId}
          checked={done}
          onChange={() => {
            if (!done)
              change.mutate({ completed: true, revision: task.revision });
          }}
        />
      )}
      {canWrite ? (
        <label htmlFor={inputId}>{task.title}</label>
      ) : (
        <span className="home-task-title">{task.title}</span>
      )}
      <span className="home-task-record">
        <DirectoryRecordLink record={task.record} />
      </span>
      {overdue && task.dueDate && (
        <time dateTime={task.dueDate}>
          {format.day(task.dueDate, { month: 'short', day: 'numeric' })}
        </time>
      )}
    </li>
  );
}
