import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, DialogClose, Input, Label } from '@crm/ui';
import {
  directoryViewInputSchema,
  type DirectoryFilters,
  type DirectoryKind,
  type DirectoryView,
} from '@crm/contracts';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from '../crm/crm-dialog';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { addView, deleteView, updateView } from './api';

export function ViewDialog({
  context,
  kind,
  filters,
  view,
  remove = false,
  close,
}: {
  context: CollaborationContext;
  kind: DirectoryKind;
  filters: DirectoryFilters;
  view?: DirectoryView | undefined;
  remove?: boolean;
  close: () => void;
}) {
  const [original] = useState(view);
  const [snapshot] = useState(filters);
  const [name, setName] = useState(view?.name ?? '');
  const [validation, setValidation] = useState('');
  const client = useQueryClient();
  const action = useMutation({
    mutationFn: async () => {
      if (remove && original)
        return deleteView(context, original.id, original.revision);
      const parsed = directoryViewInputSchema.safeParse({
        kind,
        name,
        filters: snapshot,
      });
      if (!parsed.success)
        throw new Error('Enter a view name and valid directory filters.');
      return original
        ? updateView(context, original.id, {
            name: parsed.data.name,
            filters: parsed.data.filters,
            revision: original.revision,
          })
        : addView(context, parsed.data);
    },
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: () => refreshCrm(client, context),
  });
  const title = remove
    ? 'Delete view?'
    : original
      ? 'Update view'
      : 'Save view';
  return (
    <CrmDialog
      title={title}
      description={
        remove
          ? `Remove ${original?.name} from your personal saved views.`
          : 'Save the current filters, sort order, and columns for yourself.'
      }
      close={close}
      pending={action.isPending}
      returnFocus={
        remove
          ? 'directory-delete-view'
          : original
            ? 'directory-update-view'
            : 'directory-save-view'
      }
    >
      <form
        className="auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!remove && !name.trim()) {
            setValidation('Enter a view name.');
            return;
          }
          setValidation('');
          action.mutate(undefined, { onSuccess: close });
        }}
      >
        {!remove && (
          <div className="crm-filter-field">
            <Label htmlFor="directory-view-name">View name</Label>
            <Input
              id="directory-view-name"
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
        )}
        {validation && <p role="alert">{validation}</p>}
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={action.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="submit"
            variant={remove ? 'destructive' : 'default'}
            disabled={action.isPending}
          >
            {remove ? 'Delete view' : 'Save view'}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}
