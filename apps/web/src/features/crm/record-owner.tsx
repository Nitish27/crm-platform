import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, DialogClose, toast } from '@crm/ui';
import type { LeadView } from '@crm/contracts';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import {
  DirectoryError,
  DirectoryPaging,
  DirectorySearch,
} from '../collaboration/directory-controls';
import { useDirectoryState } from '../collaboration/directory-state';
import { membersOptions } from '../collaboration/queries';
import { assignOwner, type CrmKind } from './api';
import { CrmDialog } from './crm-dialog';
import { refreshAfterConflict, refreshCrm } from './queries';

export type Owner = NonNullable<LeadView['owner']>;

export function OwnerField({
  context,
  owner,
}: {
  context: CollaborationContext;
  owner: Owner | null;
}) {
  if (!context.access.permissions.includes('members.read')) return null;
  return (
    <div>
      <dt>Owner</dt>
      <dd>{owner?.name ?? 'Unassigned'}</dd>
    </div>
  );
}

export function OwnerDialog({
  context,
  kind,
  id,
  owner,
  revision,
  returnFocus = `crm-owner-${kind}`,
  close,
}: {
  context: CollaborationContext;
  kind: CrmKind;
  id: string;
  owner: Owner | null;
  revision: number;
  returnFocus?: string;
  close: () => void;
}) {
  const state = useDirectoryState();
  const members = useQuery(membersOptions(context, state.search, state.cursor));
  const [initialRevision] = useState(revision);
  const [initialOwner] = useState(owner?.id ?? null);
  const [selected, setSelected] = useState(owner);
  const client = useQueryClient();
  const action = useMutation({
    mutationFn: () =>
      assignOwner(context, kind, id, {
        revision: initialRevision,
        ownerMembershipId: selected?.id ?? null,
      }),
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => refreshAfterConflict(client, context, error),
  });
  return (
    <CrmDialog
      title="Change owner"
      description="Choose a workspace member responsible for this record, or leave it unassigned."
      close={close}
      pending={action.isPending}
      returnFocus={returnFocus}
    >
      <p role="status">Selected owner: {selected?.name ?? 'Unassigned'}</p>
      <Button
        variant="secondary"
        disabled={action.isPending || !selected}
        onClick={() => setSelected(null)}
      >
        Clear owner
      </Button>
      <DirectorySearch
        id="crm-member-search"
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
          {members.data.members.length ? (
            <ul className="crm-company-options" aria-label="Workspace members">
              {members.data.members.map((member) => (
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
            <p role="status">No matching workspace members.</p>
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
          disabled={action.isPending || (selected?.id ?? null) === initialOwner}
          onClick={() =>
            action.mutate(undefined, {
              onSuccess: () => {
                close();
                toast.success('Owner updated');
              },
            })
          }
        >
          {action.isPending ? 'Saving…' : 'Save owner'}
        </Button>
      </div>
    </CrmDialog>
  );
}
