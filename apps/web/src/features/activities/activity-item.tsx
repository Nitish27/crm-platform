import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button, DialogClose } from '@crm/ui';
import { ACTIVITY_LABELS, type ActivityView } from '@crm/contracts';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from '../crm/crm-dialog';
import { closeDate as calendarDate } from '../crm/deal-format';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { ActivityForm } from './activity-form';
import { TaskAssigneeDialog } from './task-assignee-dialog';
import { deleteActivity, downloadActivity, updateActivity } from './api';

function RecordLink({ record }: { record: ActivityView['record'] }) {
  switch (record.kind) {
    case 'lead':
      return (
        <Link to="/leads/$leadId" params={{ leadId: record.id }}>
          {record.name}
        </Link>
      );
    case 'company':
      return (
        <Link to="/companies/$companyId" params={{ companyId: record.id }}>
          {record.name}
        </Link>
      );
    case 'contact':
      return (
        <Link to="/contacts/$contactId" params={{ contactId: record.id }}>
          {record.name}
        </Link>
      );
    case 'deal':
      return (
        <Link to="/deals/$dealId" params={{ dealId: record.id }}>
          {record.name}
        </Link>
      );
  }
}

function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ActivityItem({
  context,
  activity,
  showRecord,
  displayTime,
}: {
  context: CollaborationContext;
  activity: ActivityView;
  showRecord: boolean;
  displayTime: (value: string) => string;
}) {
  const [editing, setEditing] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [removing, setRemoving] = useState(false);
  const client = useQueryClient();
  const change = useMutation({
    mutationFn: () =>
      updateActivity(context, activity.id, {
        kind: 'TASK',
        revision: activity.revision,
        completed: !activity.completedAt,
      }),
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => refreshAfterConflict(client, context, error),
  });
  const download = useMutation({
    mutationFn: () => downloadActivity(context, activity.id),
  });
  const canWrite = context.access.permissions.includes('activities.write');
  const canDelete = context.access.permissions.includes('activities.delete');
  const editableKind =
    activity.kind === 'TASK' || activity.kind === 'NOTE'
      ? activity.kind
      : undefined;
  const file = activity.file;
  const id = activity.id;
  return (
    <li className="activity-item">
      <header>
        <p className="activity-meta">
          {ACTIVITY_LABELS[activity.kind]}
          {' · '}
          <time dateTime={activity.createdAt}>
            {displayTime(activity.createdAt)}
          </time>
        </p>
        {showRecord ? <h2>{activity.title}</h2> : <h3>{activity.title}</h3>}
        {showRecord && (
          <p className="activity-record">
            <RecordLink record={activity.record} />
          </p>
        )}
      </header>
      {activity.body && <p className="activity-body">{activity.body}</p>}
      {activity.kind === 'TASK' && (
        <p className="activity-meta">
          {activity.completedAt ? 'Completed' : 'Open'}
          {activity.dueDate && (
            <>
              {' '}
              · Due{' '}
              <time dateTime={activity.dueDate}>
                {calendarDate(activity.dueDate)}
              </time>
            </>
          )}
          {context.access.permissions.includes('members.read') && (
            <> · {activity.assignee?.name ?? 'Unassigned'}</>
          )}
        </p>
      )}
      {file && (
        <p className="activity-meta">
          {file.size < 1024
            ? `${file.size} B`
            : `${(file.size / 1024).toFixed(1)} KiB`}
        </p>
      )}
      <div className="activity-actions">
        {file && (
          <Button
            size="sm"
            variant="secondary"
            disabled={download.isPending}
            onClick={() =>
              download.mutate(undefined, {
                onSuccess: (blob) => saveFile(blob, file.name),
              })
            }
          >
            {download.isPending ? 'Downloading…' : 'Download file'}
          </Button>
        )}
        {canWrite && activity.kind === 'TASK' && (
          <Button
            size="sm"
            variant="secondary"
            disabled={change.isPending}
            onClick={() => change.mutate()}
          >
            {change.isPending
              ? 'Saving…'
              : activity.completedAt
                ? 'Reopen task'
                : 'Complete task'}
          </Button>
        )}
        {canWrite && editableKind && (
          <Button
            id={`activity-edit-${id}`}
            size="sm"
            variant="ghost"
            onClick={() => setEditing(true)}
          >
            Edit {ACTIVITY_LABELS[editableKind].toLowerCase()}
          </Button>
        )}
        {canWrite &&
          activity.kind === 'TASK' &&
          context.access.permissions.includes('crm.assign') &&
          context.access.permissions.includes('members.read') && (
            <Button
              id={`task-assign-${id}`}
              size="sm"
              variant="ghost"
              onClick={() => setAssigning(true)}
            >
              Assign task
            </Button>
          )}
        {canDelete && (
          <Button
            id={`activity-delete-${id}`}
            size="sm"
            variant="ghost"
            onClick={() => setRemoving(true)}
          >
            Remove {ACTIVITY_LABELS[activity.kind].toLowerCase()}
          </Button>
        )}
      </div>
      <AuthFeedback error={change.error ?? download.error} />
      {editing && editableKind && (
        <ActivityForm
          context={context}
          kind={editableKind}
          record={activity.record}
          activity={activity}
          returnFocus={`activity-edit-${id}`}
          close={() => setEditing(false)}
        />
      )}
      {assigning && (
        <TaskAssigneeDialog
          context={context}
          activity={activity}
          close={() => setAssigning(false)}
        />
      )}
      {removing && (
        <RemoveActivity
          context={context}
          activity={activity}
          close={() => setRemoving(false)}
        />
      )}
    </li>
  );
}

function RemoveActivity({
  context,
  activity,
  close,
}: {
  context: CollaborationContext;
  activity: ActivityView;
  close: () => void;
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
      returnFocus={`activity-delete-${activity.id}`}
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
          onClick={() => action.mutate(undefined, { onSuccess: close })}
        >
          {action.isPending ? 'Removing…' : 'Remove ' + kind}
        </Button>
      </div>
    </CrmDialog>
  );
}
