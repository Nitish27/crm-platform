import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@crm/ui';
import type { ActivityView } from '@crm/contracts';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { pinActivity } from './api';
import { rowButtonId } from './activity-display';
import type { RowActions } from './activity-row';
import {
  LogActivityDrawer,
  type LogKind,
  type NamedRecord,
} from './log-activity-drawer';
import { RemoveActivity } from './remove-activity';

/** The link that opens an entry on the Activity page. */
export const activityLink = (id: string) =>
  `${window.location.origin}/activities?activity=${encodeURIComponent(id)}`;

/**
 * Edit, pin, copy and remove for any feed, with the dialogs they open.
 * `leave` closes an open panel before a dialog takes its place.
 */
export function useActivityActions(
  context: CollaborationContext,
  {
    leave = () => {},
    record,
  }: { leave?: () => void; record?: NamedRecord } = {},
) {
  const client = useQueryClient();
  const [editing, setEditing] = useState<ActivityView | null>(null);
  const [removing, setRemoving] = useState<ActivityView | null>(null);
  const pin = useMutation({
    mutationFn: ({
      activity,
      pinned,
    }: {
      activity: ActivityView;
      pinned: boolean;
    }) => pinActivity(context, activity, pinned),
    onSuccess: (_, { pinned }) => {
      toast.success(pinned ? 'Note pinned' : 'Note unpinned');
      void refreshCrm(client, context);
    },
    onError: (error) => {
      toast.error(error.message);
      refreshAfterConflict(client, context, error);
    },
  });
  const { permissions } = context.access;
  const actions: RowActions = {
    copyLink: (activity) => {
      const link = activityLink(activity.id);
      if (!navigator.clipboard) {
        toast.error('Copying is not available in this browser.', {
          description: link,
        });
        return;
      }
      navigator.clipboard.writeText(link).then(
        () => toast.success('Link copied'),
        () =>
          toast.error('The link could not be copied.', { description: link }),
      );
    },
    ...(permissions.includes('activities.write')
      ? {
          edit: (activity: ActivityView) => {
            leave();
            setEditing(activity);
          },
          pin: (activity: ActivityView, pinned: boolean) =>
            pin.mutate({ activity, pinned }),
        }
      : {}),
    ...(permissions.includes('activities.delete')
      ? {
          remove: (activity: ActivityView) => {
            leave();
            setRemoving(activity);
          },
        }
      : {}),
  };
  const dialogs = (
    <>
      {editing && (
        <LogActivityDrawer
          context={context}
          kind={editing.kind as LogKind}
          activity={editing}
          record={record}
          returnFocus={rowButtonId(editing.id)}
          close={() => setEditing(null)}
        />
      )}
      {removing && (
        <RemoveActivity
          context={context}
          activity={removing}
          close={() => setRemoving(null)}
          onRemoved={() => {
            setRemoving(null);
            toast.success(`${removing.title} removed`);
          }}
        />
      )}
    </>
  );
  return { actions, dialogs };
}
