import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, DialogClose } from '@crm/ui';
import type { ActivityView } from '@crm/contracts';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import {
  DirectoryError,
  DirectoryPaging,
  DirectorySearch,
} from '../collaboration/directory-controls';
import { useDirectoryState } from '../collaboration/directory-state';
import { membersOptions } from '../collaboration/queries';
import { CrmDialog } from '../crm/crm-dialog';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { updateActivity } from './api';

export function TaskAssigneeDialog({
  context,
  activity,
  close,
}: {
  context: CollaborationContext;
  activity: ActivityView;
  close: () => void;
}) {
  const [original] = useState(activity);
  const [selected, setSelected] = useState(original.assignee);
  const client = useQueryClient();
  const state = useDirectoryState();
  const members = useQuery(membersOptions(context, state.search, state.cursor));
  const action = useMutation({
    mutationFn: () =>
      updateActivity(context, original.id, {
        kind: 'TASK',
        revision: original.revision,
        assigneeMembershipId: selected?.id ?? null,
      }),
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => refreshAfterConflict(client, context, error),
  });
  const options =
    members.data?.members.filter((member) => member.role.key !== 'VIEWER') ??
    [];
  return (
    <CrmDialog
      title="Assign task"
      description="Choose a workspace member who can update this task."
      pending={action.isPending}
      returnFocus={`task-assign-${activity.id}`}
      close={close}
    >
      <p role="status">Assigned to {selected?.name ?? 'no one'}</p>
      <Button
        variant="secondary"
        disabled={!selected || action.isPending}
        onClick={() => setSelected(null)}
      >
        Clear assignee
      </Button>
      <DirectorySearch
        id="task-member-search"
        label="Search workspace members"
        state={state}
      />
      {members.isPending ? (
        <p role="status">Loading members…</p>
      ) : members.isError ? (
        <DirectoryError
          error={members.error}
          retry={() => (state.cursor ? state.first() : void members.refetch())}
        />
      ) : (
        <>
          {options.length ? (
            <ul className="crm-company-options" aria-label="Workspace members">
              {options.map((member) => (
                <li key={member.id}>
                  <Button
                    variant={selected?.id === member.id ? 'secondary' : 'ghost'}
                    aria-pressed={selected?.id === member.id}
                    disabled={action.isPending}
                    onClick={() =>
                      setSelected({ id: member.id, name: member.user.name })
                    }
                  >
                    {member.user.name}{' '}
                    <span className="crm-owner-email">{member.user.email}</span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p>No eligible members on this page.</p>
          )}
          {(members.data.nextCursor || state.page > 1) && (
            <DirectoryPaging
              state={state}
              nextCursor={members.data.nextCursor}
              label="Workspace members"
            />
          )}
        </>
      )}
      <AuthFeedback error={action.error} />
      <div className="dialog-actions">
        <DialogClose asChild>
          <Button variant="secondary" disabled={action.isPending}>
            Cancel
          </Button>
        </DialogClose>
        <Button
          disabled={action.isPending || selected?.id === original.assignee?.id}
          onClick={() => action.mutate(undefined, { onSuccess: close })}
        >
          {action.isPending ? 'Saving…' : 'Save assignee'}
        </Button>
      </div>
    </CrmDialog>
  );
}
