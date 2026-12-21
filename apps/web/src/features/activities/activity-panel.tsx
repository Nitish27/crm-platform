import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Download, Pin, PinOff } from 'lucide-react';
import {
  Badge,
  Button,
  Dialog,
  DialogDescription,
  DialogTitle,
  SheetContent,
  Skeleton,
} from '@crm/ui';
import {
  ACTIVITY_LABELS,
  ACTIVITY_OUTCOME_LABELS,
  CALL_DIRECTION_LABELS,
  type ActivityView,
} from '@crm/contracts';
import { currentData } from '../../app/current-data';
import { saveFile } from '../../app/download';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { amountFormat } from '../dashboard/dashboard-format';
import { recordKinds } from '../directory/record-kinds';
import { recordTarget } from '../directory/record-target';
import { useRegionalFormat } from '../settings/use-regional-format';
import {
  authorName,
  editable,
  fileSize,
  rowButtonId,
} from './activity-display';
import { AuthorMark, KindMark } from './activity-kinds';
import type { RowActions } from './activity-row';
import { durationText, loggedLater, outcomeTone } from './activity-text';
import { downloadActivity, readActivityOptions } from './api';

/** One entry beside the feed: what happened, who logged it and its notes. */
export function ActivityPanel({
  context,
  id,
  actions,
  logAnother,
  close,
}: {
  context: CollaborationContext;
  id: string;
  actions: RowActions;
  logAnother?: ((kind: 'CALL' | 'MEETING') => void) | undefined;
  close: () => void;
}) {
  const query = useQuery(readActivityOptions(context, id));
  const activity = currentData(query)?.activity;
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <SheetContent
        side="right"
        closeLabel="Close"
        className="activity-panel"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          (
            document.getElementById(rowButtonId(id)) ??
            document.querySelector<HTMLElement>('#main h1')
          )?.focus();
        }}
      >
        <header className="ui-sheet-header activity-panel-header">
          {activity && <KindMark kind={activity.kind} />}
          <div>
            <DialogTitle>
              {activity
                ? activity.title
                : query.isPending
                  ? 'Loading activity'
                  : 'Activity unavailable'}
            </DialogTitle>
            <DialogDescription>
              {activity
                ? ACTIVITY_LABELS[activity.kind]
                : query.isPending
                  ? 'One moment.'
                  : (query.error?.message ?? 'It may have been removed.')}
            </DialogDescription>
          </div>
        </header>
        <div className="ui-sheet-body">
          {activity ? (
            <PanelBody context={context} activity={activity} />
          ) : (
            query.isPending && <Skeleton className="activity-panel-loading" />
          )}
        </div>
        {activity && (
          <PanelFooter
            activity={activity}
            actions={actions}
            logAnother={logAnother}
          />
        )}
      </SheetContent>
    </Dialog>
  );
}

function PanelBody({
  context,
  activity,
}: {
  context: CollaborationContext;
  activity: ActivityView;
}) {
  const format = useRegionalFormat();
  const download = useMutation({
    mutationFn: () => downloadActivity(context, activity.id),
  });
  const { record, file } = activity;
  const Icon = recordKinds[record.kind].icon;
  return (
    <div className="activity-panel-body">
      <dl className="activity-facts-list">
        {activity.outcome && (
          <>
            <dt>Outcome</dt>
            <dd>
              <Badge tone={outcomeTone(activity.outcome)}>
                {ACTIVITY_OUTCOME_LABELS[activity.outcome]}
              </Badge>
            </dd>
          </>
        )}
        {activity.direction && (
          <>
            <dt>Direction</dt>
            <dd>{CALL_DIRECTION_LABELS[activity.direction]}</dd>
          </>
        )}
        {activity.durationMinutes !== null && (
          <>
            <dt>Length</dt>
            <dd>{durationText(activity.durationMinutes)}</dd>
          </>
        )}
        <dt>
          {activity.kind === 'CALL' || activity.kind === 'MEETING'
            ? 'Happened'
            : 'Added'}
        </dt>
        <dd>
          <time dateTime={activity.occurredAt}>
            {format.date(activity.occurredAt)}
          </time>
        </dd>
        <dt>{activity.source === 'AUTOMATION' ? 'Added by' : 'Logged by'}</dt>
        <dd className="activity-panel-author">
          <AuthorMark activity={activity} />
          {authorName(activity, context.access.membershipId)}
          {loggedLater(activity) && (
            <span>
              {' '}
              on{' '}
              <time dateTime={activity.createdAt}>
                {format.date(activity.createdAt)}
              </time>
            </span>
          )}
        </dd>
      </dl>
      <section aria-labelledby="activity-panel-record">
        <h3 id="activity-panel-record">Record</h3>
        <div className="activity-panel-record">
          <span className="activity-panel-record-icon">
            <Icon size={16} aria-hidden="true" />
          </span>
          <span>
            <b>{record.name}</b>
            <small>
              {[
                recordKinds[record.kind].title,
                record.deal?.amount &&
                  amountFormat(format.locale, record.deal.currency).full(
                    record.deal.amount,
                  ),
                record.deal?.stage,
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </span>
          <Link {...recordTarget(record)}>
            Open {recordKinds[record.kind].title.toLowerCase()}
          </Link>
        </div>
      </section>
      {activity.body && (
        <section aria-labelledby="activity-panel-notes">
          <h3 id="activity-panel-notes">
            {activity.kind === 'NOTE' ? 'Note' : 'Notes'}
          </h3>
          <p className="activity-panel-text">{activity.body}</p>
        </section>
      )}
      {file && (
        <section aria-labelledby="activity-panel-file">
          <h3 id="activity-panel-file">File</h3>
          <div className="activity-panel-file">
            <span>
              <b>{file.name}</b>
              <small>{fileSize(file.size)}</small>
            </span>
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
              <Download size={15} aria-hidden="true" />
              {download.isPending ? 'Downloading…' : 'Download'}
            </Button>
          </div>
          <AuthFeedback error={download.error} />
        </section>
      )}
    </div>
  );
}

function PanelFooter({
  activity,
  actions,
  logAnother,
}: {
  activity: ActivityView;
  actions: RowActions;
  logAnother: ((kind: 'CALL' | 'MEETING') => void) | undefined;
}) {
  const { edit, remove, pin } = actions;
  const kind = activity.kind;
  const another =
    logAnother && (kind === 'CALL' || kind === 'MEETING') ? kind : null;
  if (!another && !(edit && editable(activity)) && !pin && !remove) return null;
  return (
    <footer className="ui-sheet-footer">
      {edit && editable(activity) && (
        <Button onClick={() => edit(activity)}>
          Edit {ACTIVITY_LABELS[kind].toLowerCase()}
        </Button>
      )}
      {another && (
        <Button variant="secondary" onClick={() => logAnother!(another)}>
          Log another {ACTIVITY_LABELS[another].toLowerCase()}
        </Button>
      )}
      {pin && kind === 'NOTE' && (
        <Button
          variant="secondary"
          onClick={() => pin(activity, !activity.pinned)}
        >
          {activity.pinned ? (
            <PinOff size={15} aria-hidden="true" />
          ) : (
            <Pin size={15} aria-hidden="true" />
          )}
          {activity.pinned ? 'Unpin note' : 'Pin to record'}
        </Button>
      )}
      {remove && kind !== 'TASK' && (
        <Button variant="ghost" onClick={() => remove(activity)}>
          Remove
        </Button>
      )}
    </footer>
  );
}
