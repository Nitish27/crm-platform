import {
  OPEN_TASK_STATUSES,
  TASK_STATUS_LABELS,
  type ActivityView,
  type TaskDue,
  type TaskPriority,
  type TaskStatus,
} from '@crm/contracts';
import { addDays } from './task-format';
import type { TaskGroupBy, TaskView } from './task-search';

export type Person = { id: string; name: string };

/** One change to a task. Each is saved on its own, so it can be undone. */
export type TaskPatch = {
  status?: TaskStatus;
  /** Reopens a finished task at the stage it had. */
  completed?: false;
  dueDate?: string | null;
  priority?: TaskPriority;
  assignee?: Person | null;
};

/** What the activities endpoint is asked for. */
export type TaskFilter = {
  mine?: true;
  taskState?: 'open';
  taskStatus?: TaskStatus;
  due?: TaskDue;
  priority?: TaskPriority;
  assignee?: string;
  completedDays?: number;
  sort: 'due' | 'completed';
};

export type TaskGroup = {
  key: string;
  title: string;
  /** The person's own name, when the group is a person. */
  person?: string;
  /** Null when the view's filter can match nothing here. */
  filter: TaskFilter | null;
  /** What moving a task here changes. Null when it cannot be moved here. */
  patch: TaskPatch | null;
  empty: string;
};

/** How far back the Done column looks until older tasks are asked for. */
export const DONE_DAYS = 14;

const dueGroups: { key: TaskDue; title: string; empty: string }[] = [
  { key: 'overdue', title: 'Overdue', empty: 'Nothing is overdue.' },
  { key: 'today', title: 'Today', empty: 'Nothing is due today.' },
  { key: 'next7', title: 'Next 7 days', empty: 'Nothing is due this soon.' },
  { key: 'later', title: 'Later', empty: 'Nothing is planned later.' },
  { key: 'none', title: 'No date', empty: 'Every task has a date.' },
];
const statusEmpty: Record<TaskStatus, string> = {
  TODO: 'Nothing to start.',
  IN_PROGRESS: 'Nothing in progress.',
  WAITING: 'Nothing is waiting on anyone.',
  DONE: `Nothing finished in the last ${DONE_DAYS} days.`,
};

function dueKey(dueDate: string | null, today: string): TaskDue {
  if (!dueDate) return 'none';
  if (dueDate < today) return 'overdue';
  if (dueDate === today) return 'today';
  return dueDate <= addDays(today, 7) ? 'next7' : 'later';
}

/** The columns of the board and the sections of the list. */
export function taskGroups({
  view,
  today,
  me,
  people,
}: {
  view: TaskView;
  today: string;
  me: string;
  people: readonly Person[];
}): TaskGroup[] {
  const base: TaskFilter = {
    ...(view.scope === 'mine' ? { mine: true } : {}),
    ...(view.show === 'high' ? { priority: 'HIGH' } : {}),
    ...(view.show === 'overdue' || view.show === 'today'
      ? { due: view.show }
      : {}),
    sort: 'due',
  };
  if (view.group === 'status')
    return [
      ...OPEN_TASK_STATUSES.map((status) => ({
        key: status,
        title: TASK_STATUS_LABELS[status],
        filter: { ...base, taskStatus: status },
        patch: { status },
        empty: statusEmpty[status],
      })),
      {
        key: 'DONE',
        title: TASK_STATUS_LABELS.DONE,
        filter: view.show
          ? null
          : {
              ...base,
              taskStatus: 'DONE',
              completedDays: DONE_DAYS,
              sort: 'completed',
            },
        patch: { status: 'DONE' },
        empty: view.show
          ? 'This filter shows open tasks only.'
          : statusEmpty.DONE,
      },
    ];
  const open: TaskFilter = { ...base, taskState: 'open' };
  if (view.group === 'due') {
    const dates: Record<TaskDue, TaskPatch | null> = {
      overdue: null,
      today: { dueDate: today },
      next7: { dueDate: addDays(today, 1) },
      later: { dueDate: addDays(today, 8) },
      none: { dueDate: null },
    };
    return dueGroups.map(({ key, title, empty }) => ({
      key,
      title,
      filter: base.due && base.due !== key ? null : { ...open, due: key },
      patch: dates[key],
      empty: base.due && base.due !== key ? 'Hidden by the filter.' : empty,
    }));
  }
  const ordered = [
    ...people.filter(({ id }) => id === me),
    ...people.filter(({ id }) => id !== me),
  ];
  return [
    ...ordered.map((person) => ({
      key: person.id,
      title: person.id === me ? `${person.name} (you)` : person.name,
      person: person.name,
      filter: { ...open, assignee: person.id },
      patch: { assignee: person },
      empty: 'No matching tasks.',
    })),
    {
      key: 'unassigned',
      title: 'Unassigned',
      filter: { ...open, assignee: 'unassigned' },
      patch: { assignee: null },
      empty: 'Every task has an owner.',
    },
  ];
}

/** The group a task belongs to, or null when none of them holds it. */
export function groupKeyOf(
  task: ActivityView,
  group: TaskGroupBy,
  today: string,
): string | null {
  if (group === 'status') return task.status;
  if (task.status === 'DONE') return null;
  return group === 'due'
    ? dueKey(task.dueDate, today)
    : (task.assignee?.id ?? 'unassigned');
}

/** Repeats the server's filters for a task that has just changed here. */
export function matchesView(
  task: ActivityView,
  view: TaskView,
  search: string,
  today: string,
  me: string,
) {
  const open = task.status !== 'DONE';
  const shown =
    !view.show ||
    (open &&
      (view.show === 'high'
        ? task.priority === 'HIGH'
        : dueKey(task.dueDate, today) === view.show));
  const text = `${task.title}\n${task.body}`.toLowerCase();
  return (
    shown &&
    (view.scope === 'all' || task.assignee?.id === me) &&
    text.includes(search.toLowerCase())
  );
}

/** The task as it will be once the server accepts the change. */
export function applyPatch(
  task: ActivityView,
  { completed, ...patch }: TaskPatch,
): ActivityView {
  const status = completed === false ? 'TODO' : patch.status;
  return {
    ...task,
    ...patch,
    ...(status
      ? {
          status,
          completedAt:
            status === 'DONE'
              ? (task.completedAt ?? new Date().toISOString())
              : null,
        }
      : {}),
  };
}

export function reversePatch(task: ActivityView, patch: TaskPatch): TaskPatch {
  return {
    ...(patch.status || patch.completed === false
      ? { status: task.status ?? 'TODO' }
      : {}),
    ...('dueDate' in patch ? { dueDate: task.dueDate } : {}),
    ...('priority' in patch ? { priority: task.priority ?? 'NORMAL' } : {}),
    ...('assignee' in patch ? { assignee: task.assignee } : {}),
  };
}
