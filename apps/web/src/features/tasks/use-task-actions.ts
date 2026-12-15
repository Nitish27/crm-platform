import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@crm/ui';
import type { ActivityUpdate, ActivityView } from '@crm/contracts';
import { updateActivity } from '../activities/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { applyPatch, reversePatch, type TaskPatch } from './task-groups';

/** A change shown before the lists that hold the task have caught up. */
export type PendingTask = { task: ActivityView; saving: boolean };
export type PendingTasks = Readonly<Record<string, PendingTask>>;

export const taskButtonId = (id: string) => `task-${id}`;

function toUpdate(
  { assignee, ...patch }: TaskPatch,
  revision: number,
): ActivityUpdate {
  return {
    kind: 'TASK',
    revision,
    ...patch,
    ...(assignee === undefined
      ? {}
      : { assigneeMembershipId: assignee?.id ?? null }),
  };
}

/** Saves one change at a time for each task and offers to undo it. */
export function useTaskActions(context: CollaborationContext) {
  const client = useQueryClient();
  const [pending, setPending] = useState<PendingTasks>({});
  const show = (task: ActivityView, saving: boolean) =>
    setPending((current) => ({ ...current, [task.id]: { task, saving } }));
  const settle = (shown: ActivityView) =>
    setPending((current) => {
      // A later change to the same task is still waiting for its own answer.
      if (current[shown.id]?.task !== shown) return current;
      const rest = { ...current };
      delete rest[shown.id];
      return rest;
    });

  async function change(
    task: ActivityView,
    patch: TaskPatch,
    message: string,
    undo?: 'undo',
  ): Promise<void> {
    let shown = applyPatch(task, patch);
    show(shown, true);
    try {
      const { activity } = await updateActivity(
        context,
        task.id,
        toUpdate(patch, task.revision),
      );
      shown = activity;
      show(activity, false);
      toast.success(message, {
        description: task.title,
        ...(undo
          ? {}
          : {
              action: {
                label: 'Undo',
                onClick: () =>
                  void change(
                    activity,
                    reversePatch(task, patch),
                    'Change undone',
                    'undo',
                  ),
              },
            }),
      });
      await refreshCrm(client, context);
    } catch (error) {
      const failure = error instanceof Error ? error : new Error();
      toast.error('The task was not changed', {
        description: failure.message,
      });
      await refreshAfterConflict(client, context, failure);
    } finally {
      settle(shown);
      // The card was drawn again in another column, so follow it there.
      requestAnimationFrame(() => {
        if (document.activeElement === document.body)
          (
            document.getElementById(taskButtonId(task.id)) ??
            document.querySelector<HTMLElement>('#main h1')
          )?.focus();
      });
    }
  }
  return { pending, change };
}
