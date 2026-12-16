import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, DialogClose } from '@crm/ui';
import { ACTIVITY_LABELS, type ActivityView } from '@crm/contracts';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from '../crm/crm-dialog';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { removeButtonId } from './activity-display';
import { deleteActivity } from './api';

/** Asks before removing an entry for good. */
export function RemoveActivity({
  context,
  activity,
  close,
  onRemoved = close,
}: {
  context: CollaborationContext;
  activity: ActivityView;
  close: () => void;
  onRemoved?: () => void;
}) {
  const [revision] = useState(activity.revision);
  const client = useQueryClient();
  const action = useMutation({
    mutationFn: () => deleteActivity(context, activity.id, revision),
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => refreshAfterConflict(client, context, error),
  });
  const kind = ACTIVITY_LABELS[activity.kind].toLowerCase();
  return (
    <CrmDialog
      title={`Remove ${kind}?`}
      description={`Permanently remove ${activity.title} from this record.`}
      pending={action.isPending}
      returnFocus={removeButtonId(activity.id)}
      close={close}
    >
      <AuthFeedback error={action.error} />
      <div className="dialog-actions">
        <DialogClose asChild>
          <Button variant="secondary" disabled={action.isPending}>
            Cancel
          </Button>
        </DialogClose>
        <Button
          variant="destructive"
          disabled={action.isPending}
          onClick={() => action.mutate(undefined, { onSuccess: onRemoved })}
        >
          {action.isPending ? 'Removing…' : 'Remove ' + kind}
        </Button>
      </div>
    </CrmDialog>
  );
}
