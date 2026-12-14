import { createContext, useContext } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { ActivityView } from '@crm/contracts';
import { currentData } from '../../app/current-data';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import type { useRegionalFormat } from '../settings/use-regional-format';
import {
  groupKeyOf,
  matchesView,
  type TaskFilter,
  type TaskGroup,
  type TaskPatch,
} from './task-groups';
import type { TaskView } from './task-search';
import { taskListOptions } from './tasks-api';
import type { PendingTasks } from './use-task-actions';

export type TaskBoardState = {
  context: CollaborationContext;
  view: TaskView;
  search: string;
  /** Today in the workspace time zone. */
  today: string;
  format: ReturnType<typeof useRegionalFormat>;
  groups: TaskGroup[];
  pending: PendingTasks;
  change: (task: ActivityView, patch: TaskPatch, message: string) => void;
  canWrite: boolean;
  /** Whether cards can move between the groups shown now. */
  canMove: boolean;
  seesPeople: boolean;
  openTask: (id: string) => void;
  /** Opens the drawer, filled in with what a column stands for. */
  addTask: (returnFocus: string, start: TaskPatch) => void;
  dragged: ActivityView | null;
  drag: (task: ActivityView | null) => void;
};

export const TaskBoardContext = createContext<TaskBoardState | null>(null);

export function useTaskBoard() {
  const state = useContext(TaskBoardContext);
  if (!state) throw new Error('Task groups need the tasks page');
  return state;
}

const byDue = (a: ActivityView, b: ActivityView) =>
  (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
  a.id.localeCompare(b.id);
const byCompletion = (a: ActivityView, b: ActivityView) =>
  (b.completedAt ?? '').localeCompare(a.completedAt ?? '');

/** A group's tasks, with changes that are still being saved already in place. */
export function useTaskGroup(
  group: TaskGroup,
  filter: TaskFilter | null = group.filter,
) {
  const { context, view, search, today, pending } = useTaskBoard();
  const query = useInfiniteQuery(taskListOptions(context, filter, search));
  const pages = currentData(query)?.pages;
  const loaded = pages?.flatMap(({ activities }) => activities) ?? [];
  const kept = loaded.filter(({ id }) => !pending[id]);
  const here = filter
    ? Object.values(pending)
        .map(({ task }) => task)
        .filter(
          (task) =>
            groupKeyOf(task, view.group, today) === group.key &&
            matchesView(task, view, search, today, context.access.membershipId),
        )
    : [];
  return {
    query,
    ready: !filter || Boolean(pages),
    tasks: here.length
      ? [...kept, ...here].sort(
          filter?.sort === 'completed' ? byCompletion : byDue,
        )
      : kept,
    total: Math.max(
      0,
      (pages?.[0]?.total ?? 0) - (loaded.length - kept.length) + here.length,
    ),
  };
}
