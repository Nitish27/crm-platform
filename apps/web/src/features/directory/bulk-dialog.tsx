import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, DialogClose, Input, Label, toast } from '@crm/ui';
import type {
  DirectoryBulk,
  DirectoryKind,
  DirectoryRecord,
} from '@crm/contracts';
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
import { bulkUpdate } from './api';

export function BulkDialog({
  context,
  kind,
  actionType,
  records,
  close,
  applied,
}: {
  context: CollaborationContext;
  kind: DirectoryKind;
  actionType: 'assign' | 'tag';
  records: DirectoryRecord[];
  close: () => void;
  applied: () => void;
}) {
  const [selection] = useState(
    records.map(({ id, revision }) => ({ id, revision })),
  );
  const [tag, setTag] = useState('');
  const [owner, setOwner] = useState<
    { id: string; name: string } | null | undefined
  >();
  const page = useDirectoryState();
  const members = useQuery({
    ...membersOptions(context, page.search, page.cursor),
    enabled: actionType === 'assign',
  });
  const client = useQueryClient();
  const action = useMutation({
    mutationFn: (input: DirectoryBulk) => bulkUpdate(context, input),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: () => refreshCrm(client, context),
  });
  const submit = () => {
    if (actionType === 'assign' ? owner === undefined : !tag.trim()) return;
    action.mutate(
      actionType === 'assign'
        ? {
            kind,
            records: selection,
            action: 'assign',
            ownerMembershipId: owner?.id ?? null,
          }
        : { kind, records: selection, action: 'tag', title: tag },
      {
        onSuccess: ({ changed }) => {
          applied();
          toast.success(`${changed} records updated`);
        },
      },
    );
  };
  const title =
    actionType === 'assign'
      ? 'Assign selected records'
      : 'Tag selected records';
  return (
    <CrmDialog
      title={title}
      description={`Apply the change to all ${selection.length} selected records.`}
      close={close}
      pending={action.isPending}
      returnFocus={'directory-bulk-' + actionType}
    >
      {actionType === 'tag' ? (
        <div className="crm-filter-field">
          <Label htmlFor="bulk-tag">Tag name</Label>
          <Input
            id="bulk-tag"
            value={tag}
            maxLength={40}
            onChange={(event) => setTag(event.target.value)}
          />
        </div>
      ) : (
        <div className="auth-form">
          <div className="directory-actions">
            <p role="status">
              {owner === undefined
                ? 'Choose an owner'
                : (owner?.name ?? 'Unassigned')}
            </p>
            <Button
              variant="secondary"
              disabled={action.isPending}
              onClick={() => setOwner(null)}
            >
              Clear owner
            </Button>
          </div>
          <DirectorySearch
            id="directory-bulk-members"
            label="Search workspace members"
            state={page}
          />
          {members.isError ? (
            <DirectoryError
              error={members.error}
              retry={() =>
                page.cursor ? page.first() : void members.refetch()
              }
            />
          ) : members.isPending ? (
            <p role="status">Loading members…</p>
          ) : (
            <>
              <ul
                className="crm-company-options"
                aria-label="Workspace members"
              >
                {members.data.members.map((member) => (
                  <li key={member.id}>
                    <Button
                      variant="ghost"
                      aria-pressed={owner?.id === member.id}
                      onClick={() =>
                        setOwner({ id: member.id, name: member.user.name })
                      }
                    >
                      {member.user.name}{' '}
                      <span className="crm-owner-email">
                        {member.user.email}
                      </span>
                    </Button>
                  </li>
                ))}
              </ul>
              {(members.data.nextCursor || page.page > 1) && (
                <DirectoryPaging
                  state={page}
                  nextCursor={members.data.nextCursor}
                  label="Workspace members"
                />
              )}
            </>
          )}
        </div>
      )}
      <AuthFeedback error={action.error} />
      <div className="dialog-actions">
        <DialogClose asChild>
          <Button variant="secondary" disabled={action.isPending}>
            Cancel
          </Button>
        </DialogClose>
        <Button
          disabled={
            action.isPending ||
            (actionType === 'assign' ? owner === undefined : !tag.trim())
          }
          onClick={submit}
        >
          Apply to selected
        </Button>
      </div>
    </CrmDialog>
  );
}
