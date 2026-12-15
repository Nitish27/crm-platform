import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Checkbox, toast } from '@crm/ui';
import type { ActivityView, Today } from '@crm/contracts';
import { updateActivity } from '../activities/api';
import {
  leadsOptions as leadListOptions,
  refreshAfterConflict,
  refreshCrm,
} from '../crm/queries';
import { DirectoryRecordLink } from '../directory/record-link';
import { plural, shortDay } from './dashboard-format';
import { todayOptions } from './today-api';
import { useDashboard } from './use-dashboard';
import { Empty, Widget, WidgetData } from './widget';

const headingId = 'dashboard-priorities';

export function PrioritiesWidget() {
  const { context } = useDashboard();
  const today = useQuery(todayOptions(context));
  const readsTasks = context.access.permissions.includes('activities.read');
  return (
    <Widget
      id="priorities"
      title="My priorities"
      actions={
        readsTasks && (
          <Link to="/tasks" className="dash-more">
            All tasks
          </Link>
        )
      }
    >
      <WidgetData query={today} loading="your priorities" height={360}>
        {(data) => <Priorities today={data} />}
      </WidgetData>
    </Widget>
  );
}

function Priorities({ today }: { today: Today }) {
  const { context, format } = useDashboard();
  const { tasks, meetings, date } = today;
  const readsLeads = context.access.permissions.includes('leads.read');
  const leads = useQuery({
    ...leadListOptions(context, '', undefined, 'NEW', 'unassigned'),
    enabled: readsLeads,
  });
  const unassigned = readsLeads ? (leads.data?.total ?? 0) : 0;
  const groups = [
    {
      title: 'Overdue',
      items: (tasks?.items ?? []).filter(({ dueDate }) => dueDate! < date),
    },
    {
      title: 'Due today',
      items: (tasks?.items ?? []).filter(({ dueDate }) => dueDate === date),
    },
  ].filter(({ items }) => items.length);
  const more = tasks
    ? tasks.overdueCount + tasks.todayCount - tasks.items.length
    : 0;
  return (
    <div className="dash-priorities">
      {groups.map(({ title, items }) => (
        <div key={title}>
          <h3 data-overdue={title === 'Overdue'} id={`priorities-${title}`}>
            {title}
          </h3>
          <ul className="dash-tasks" aria-labelledby={`priorities-${title}`}>
            {items.map((task) => (
              <Task key={task.id} task={task} overdue={title === 'Overdue'} />
            ))}
          </ul>
        </div>
      ))}
      {more > 0 && (
        <Link className="dash-more" to="/tasks">
          Show {format.number(more)} more
        </Link>
      )}
      {tasks && !groups.length && (
        <Empty>You have no tasks due today or earlier.</Empty>
      )}
      {meetings && meetings.length > 0 && (
        <div>
          <h3>Meetings today</h3>
          <ul className="dash-meetings">
            {meetings.map(({ id, title, startsAt, contact }) => (
              <li key={id}>
                <time dateTime={startsAt}>{format.time(startsAt)}</time>
                <div>
                  <span>{title}</span>
                  {contact && (
                    <Link
                      to="/contacts/$contactId"
                      params={{ contactId: contact.id }}
                    >
                      {contact.name}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {unassigned > 0 && (
        <p className="dash-unassigned">
          <Link to="/leads" search={{ owner: 'unassigned', status: 'NEW' }}>
            {plural(format.locale, unassigned, 'new lead')} without an owner
          </Link>
        </p>
      )}
    </div>
  );
}

function Task({ task, overdue }: { task: ActivityView; overdue: boolean }) {
  const { context, format, today } = useDashboard();
  const client = useQueryClient();
  const failed = (error: Error) => {
    toast.error('The task was not changed', { description: error.message });
    return refreshAfterConflict(client, context, error);
  };
  const complete = (completed: boolean, revision: number) =>
    updateActivity(context, task.id, { kind: 'TASK', revision, completed });
  const change = useMutation({
    mutationFn: () => complete(true, task.revision),
    onSuccess: async ({ activity }) => {
      toast.success('Task completed', {
        description: task.title,
        action: {
          label: 'Undo',
          onClick: () =>
            void complete(false, activity.revision).then(
              () => refreshCrm(client, context),
              failed,
            ),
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
  const inputId = `dashboard-task-${task.id}`;
  const canWrite = context.access.permissions.includes('activities.write');
  return (
    <li data-done={done}>
      {canWrite && (
        <Checkbox
          id={inputId}
          checked={done}
          onChange={() => {
            if (!done) change.mutate();
          }}
        />
      )}
      <div>
        {canWrite ? (
          <label htmlFor={inputId}>{task.title}</label>
        ) : (
          <span>{task.title}</span>
        )}
        <small>
          <DirectoryRecordLink record={task.record} />
        </small>
      </div>
      {overdue && task.dueDate && (
        <time dateTime={task.dueDate}>
          {shortDay(task.dueDate, today, format.locale)}
        </time>
      )}
    </li>
  );
}
