import { Link } from '@tanstack/react-router';
import {
  Ellipsis,
  Link2,
  Pencil,
  Pin,
  PinOff,
  PhoneIncoming,
  PhoneOutgoing,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from '@crm/ui';
import {
  ACTIVITY_OUTCOME_LABELS,
  CALL_DIRECTION_LABELS,
  TASK_STATUS_LABELS,
  type ActivityRecord,
  type ActivityView,
} from '@crm/contracts';
import { amountFormat } from '../dashboard/dashboard-format';
import { recordKinds } from '../directory/record-kinds';
import type { useRegionalFormat } from '../settings/use-regional-format';
import {
  authorName,
  editable,
  fileSize,
  recordText,
  removeButtonId,
  rowButtonId,
  shortName,
} from './activity-display';
import { AuthorMark, KindMark } from './activity-kinds';
import {
  activitySentence,
  durationText,
  loggedLater,
  outcomeTone,
} from './activity-text';
import { zonedDay } from './activity-time';
import type { ActivityViewMode } from './activity-search';

export type RegionalFormat = ReturnType<typeof useRegionalFormat>;

/** What a reader may do to an entry; each is left out when not allowed. */
export type RowActions = {
  edit?: (activity: ActivityView) => void;
  remove?: (activity: ActivityView) => void;
  pin?: (activity: ActivityView, pinned: boolean) => void;
  copyLink?: (activity: ActivityView) => void;
};

function RecordChip({
  record,
  locale,
}: {
  record: ActivityView['record'];
  locale: string;
}) {
  const Icon = recordKinds[record.kind].icon;
  const { deal } = record;
  return (
    <span className="activity-record">
      <Icon size={12} aria-hidden="true" />
      <span className="activity-hidden">
        {recordKinds[record.kind].title}:{' '}
      </span>
      <b>{record.name}</b>
      {deal?.amount && (
        <span>{amountFormat(locale, deal.currency).full(deal.amount)}</span>
      )}
      {deal && <span>{deal.stage}</span>}
    </span>
  );
}

/** Opens the entry: tasks in the task panel, everything else beside the feed. */
function OpenEntry({
  activity,
  onOpen,
  children,
}: {
  activity: ActivityView;
  onOpen: (activity: ActivityView) => void;
  children: React.ReactNode;
}) {
  if (activity.kind === 'TASK')
    return (
      <Link
        id={rowButtonId(activity.id)}
        className="activity-open"
        to="/tasks"
        search={{ scope: 'all', task: activity.id }}
      >
        {children}
      </Link>
    );
  return (
    <button
      id={rowButtonId(activity.id)}
      type="button"
      className="activity-open"
      onClick={() => onOpen(activity)}
    >
      {children}
    </button>
  );
}

function Facts({ activity }: { activity: ActivityView }) {
  const facts = [
    activity.direction && (
      <span key="direction" className="activity-direction">
        {activity.direction === 'OUTBOUND' ? (
          <PhoneOutgoing size={12} aria-hidden="true" />
        ) : (
          <PhoneIncoming size={12} aria-hidden="true" />
        )}
        {CALL_DIRECTION_LABELS[activity.direction]}
      </span>
    ),
    activity.durationMinutes !== null && (
      <span key="length">{durationText(activity.durationMinutes)}</span>
    ),
  ].filter(Boolean);
  return (
    <>
      {activity.outcome && (
        <Badge tone={outcomeTone(activity.outcome)}>
          {ACTIVITY_OUTCOME_LABELS[activity.outcome]}
        </Badge>
      )}
      {facts}
    </>
  );
}

function RowMenu({
  activity,
  actions,
}: {
  activity: ActivityView;
  actions: RowActions;
}) {
  const { edit, remove, pin, copyLink } = actions;
  const canEdit = edit && editable(activity);
  const canPin = pin && activity.kind === 'NOTE';
  const canRemove = remove && activity.kind !== 'TASK';
  const canCopy = copyLink && activity.kind !== 'TASK';
  if (!canEdit && !canPin && !canRemove && !canCopy) return null;
  return (
    <div className="activity-row-actions">
      {canEdit && (
        <Button
          size="icon"
          variant="ghost"
          aria-label={`Edit ${activity.title}`}
          onClick={() => edit(activity)}
        >
          <Pencil size={15} aria-hidden="true" />
        </Button>
      )}
      {(canPin || canRemove || canCopy) && (
        <Menu>
          <MenuTrigger asChild>
            <Button
              id={removeButtonId(activity.id)}
              size="icon"
              variant="ghost"
              aria-label={`More for ${activity.title}`}
            >
              <Ellipsis size={15} aria-hidden="true" />
            </Button>
          </MenuTrigger>
          <MenuContent align="end">
            {canPin && (
              <MenuItem onSelect={() => pin(activity, !activity.pinned)}>
                {activity.pinned ? (
                  <PinOff size={15} aria-hidden="true" />
                ) : (
                  <Pin size={15} aria-hidden="true" />
                )}
                {activity.pinned ? 'Unpin note' : 'Pin to record'}
              </MenuItem>
            )}
            {canCopy && (
              <MenuItem onSelect={() => copyLink(activity)}>
                <Link2 size={15} aria-hidden="true" /> Copy link
              </MenuItem>
            )}
            {canRemove && (
              <>
                {(canPin || canCopy) && <MenuSeparator />}
                <MenuItem onSelect={() => remove(activity)}>
                  <Trash2 size={15} aria-hidden="true" /> Remove
                </MenuItem>
              </>
            )}
          </MenuContent>
        </Menu>
      )}
    </div>
  );
}

/** One entry in a feed, compact on one line or detailed with its notes. */
export function ActivityRow({
  activity,
  view,
  record,
  me,
  selected,
  format,
  actions,
  onOpen,
}: {
  activity: ActivityView;
  view: ActivityViewMode;
  /** On a record's timeline, the record whose own entries need no label. */
  record?: ActivityRecord | undefined;
  me: string;
  selected: boolean;
  format: RegionalFormat;
  actions: RowActions;
  onOpen: (activity: ActivityView) => void;
}) {
  const who = authorName(activity, me);
  const elsewhere = record && activity.record.id !== record.id;
  const done = activity.kind === 'TASK' && activity.status === 'DONE';
  const title =
    activity.kind === 'TAG' ? `Tag · ${activity.title}` : activity.title;
  const later = loggedLater(activity);
  const time = (
    <time dateTime={activity.occurredAt} className="activity-time">
      {format.time(activity.occurredAt)}
      {later && (
        <small>
          logged{' '}
          {zonedDay(activity.createdAt, format.timeZone) ===
          zonedDay(activity.occurredAt, format.timeZone)
            ? format.time(activity.createdAt)
            : format.date(activity.createdAt)}
        </small>
      )}
    </time>
  );
  const snippet =
    activity.kind === 'FILE'
      ? activity.file && fileSize(activity.file.size)
      : activity.kind === 'TASK'
        ? !done && activity.dueDate
          ? `Due ${dueText(format, activity.dueDate)}`
          : ''
        : activity.body.split('\n')[0];

  if (view === 'compact')
    return (
      <li className="activity-row" data-view="compact" data-selected={selected}>
        <KindMark kind={activity.kind} size="sm" />
        <span className="activity-who">
          <AuthorMark activity={activity} />
          {who === 'You' || who === 'Automation' || who === 'A teammate'
            ? who
            : shortName(who)}
        </span>
        <span className="activity-line">
          <OpenEntry activity={activity} onOpen={onOpen}>
            <span className="activity-title" data-done={done}>
              {title}
            </span>
          </OpenEntry>
          {activity.outcome && (
            <Badge tone={outcomeTone(activity.outcome)}>
              {ACTIVITY_OUTCOME_LABELS[activity.outcome]}
            </Badge>
          )}
          {done && <Badge tone="success">Done</Badge>}
          {activity.pinned && record && <Badge tone="warning">Pinned</Badge>}
          {snippet && <span className="activity-snippet">{snippet}</span>}
        </span>
        <span className="activity-where">
          {record
            ? elsewhere && `on ${activity.record.name}`
            : recordText(activity.record, format.locale)}
        </span>
        {time}
        <RowMenu activity={activity} actions={actions} />
      </li>
    );

  return (
    <li
      className="activity-row"
      data-view="detailed"
      data-kind={activity.kind}
      data-selected={selected}
    >
      <KindMark kind={activity.kind} />
      <div className="activity-main">
        <p className="activity-sentence">
          <AuthorMark activity={activity} />
          <b>{who}</b> {activitySentence(activity)}
          {activity.kind === 'TAG' && (
            <>
              {' '}
              <OpenEntry activity={activity} onOpen={onOpen}>
                <Badge>{activity.title}</Badge>
              </OpenEntry>
            </>
          )}
          {elsewhere && (
            <span className="activity-elsewhere">
              {' '}
              · on {activity.record.name}
            </span>
          )}
        </p>
        {activity.kind !== 'TAG' && (
          <p className="activity-heading">
            <OpenEntry activity={activity} onOpen={onOpen}>
              <span className="activity-title" data-done={done}>
                {activity.title}
              </span>
            </OpenEntry>
            {activity.pinned && record && (
              <Badge tone="warning">
                <Pin size={11} aria-hidden="true" /> Pinned
              </Badge>
            )}
          </p>
        )}
        <div className="activity-facts">
          <Facts activity={activity} />
          {activity.kind === 'TASK' && !done && (
            <>
              {activity.dueDate && (
                <Badge tone="accent">
                  Due {dueText(format, activity.dueDate)}
                </Badge>
              )}
              {activity.status && activity.status !== 'TODO' && (
                <span>{TASK_STATUS_LABELS[activity.status]}</span>
              )}
              {activity.assignee && (
                <span>Assigned to {activity.assignee.name}</span>
              )}
            </>
          )}
          {activity.kind === 'FILE' && activity.file && (
            <span>{fileSize(activity.file.size)}</span>
          )}
          {!record && activity.kind !== 'TAG' && (
            <RecordChip record={activity.record} locale={format.locale} />
          )}
          {!record && activity.kind === 'TAG' && (
            <span>on {activity.record.name}</span>
          )}
        </div>
        {activity.body && activity.kind !== 'TASK' && (
          <p className="activity-preview">{activity.body}</p>
        )}
      </div>
      <div className="activity-side">
        {time}
        <RowMenu activity={activity} actions={actions} />
      </div>
    </li>
  );
}

const dueText = (format: RegionalFormat, day: string) =>
  format.day(day, { month: 'short', day: 'numeric' });
