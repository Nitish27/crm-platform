import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Check, Ellipsis, Pin } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
  Segmented,
  Switch,
  toast,
} from '@crm/ui';
import type {
  ActivityKind,
  ActivityRecord,
  ActivityView,
} from '@crm/contracts';
import { currentData } from '../../app/current-data';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { useRegionalFormat } from '../settings/use-regional-format';
import { ActivityFeed } from './activity-feed';
import { TypeChips } from './activity-filters';
import { authorName } from './activity-display';
import { KindMark } from './activity-kinds';
import { ActivityPanel } from './activity-panel';
import type { RegionalFormat } from './activity-row';
import type { ActivityViewMode } from './activity-search';
import { zonedDay } from './activity-time';
import { ActivityForm } from './activity-form';
import {
  activityCountsOptions,
  pinnedNoteOptions,
  summaryAccessOptions,
  updateActivity,
  upNextOptions,
  type FeedFilters,
} from './api';
import { ConversationSummaryDialog } from './conversation-summary-dialog';
import { LogActivityDrawer, type LogKind } from './log-activity-drawer';
import { useActivityActions } from './use-activity-actions';

type Adding = LogKind | 'TASK' | 'TAG' | 'SUMMARY';
const addId = (kind: Adding) => `activity-add-${kind}`;
const related = {
  company: 'Include its contacts and deals',
  contact: 'Include their deals',
} as const;

/** A record's activity: what to add, what is next, and what happened. */
export function RecordTimeline({
  context,
  record,
  name,
  revision,
}: {
  context: CollaborationContext;
  record: ActivityRecord;
  name: string;
  revision: number;
}) {
  const format = useRegionalFormat();
  const [adding, setAdding] = useState<Adding | null>(null);
  const [type, setType] = useState<ActivityKind>();
  const [view, setView] = useState<ActivityViewMode>('detailed');
  const [withRelated, setWithRelated] = useState(true);
  const [open, setOpen] = useState<string>();
  const named = { ...record, name };
  const rollsUp =
    (record.kind === 'company' || record.kind === 'contact') && withRelated;
  const filters: FeedFilters = {
    record,
    ...(rollsUp ? { related: true } : {}),
    ...(type ? { kind: type } : {}),
  };
  const counts = useQuery(activityCountsOptions(context, filters));
  const { actions, dialogs } = useActivityActions(context, {
    leave: () => setOpen(undefined),
    record: named,
  });
  const canWrite = context.access.permissions.includes('activities.write');

  return (
    <section
      className="record-activity"
      aria-labelledby="record-activity-heading"
    >
      <h2 id="record-activity-heading">Activity</h2>
      {canWrite && <Composer context={context} name={name} add={setAdding} />}
      <UpNext context={context} record={record} format={format} />
      <PinnedNote
        context={context}
        record={record}
        format={format}
        unpin={actions.pin}
        edit={actions.edit}
      />
      <div className="record-activity-tools">
        <TypeChips
          counts={currentData(counts)?.counts}
          type={type}
          locale={format.locale}
          onChange={setType}
        />
        <div className="record-activity-options">
          {(record.kind === 'company' || record.kind === 'contact') && (
            <label className="record-activity-related">
              <Switch checked={withRelated} onCheckedChange={setWithRelated} />
              {related[record.kind]}
            </label>
          )}
          <Segmented
            label="View"
            value={view}
            options={[
              { value: 'compact', label: 'Compact' },
              { value: 'detailed', label: 'Detailed' },
            ]}
            onValueChange={setView}
          />
        </div>
      </div>
      <div role="region" aria-label="Activity timeline">
        <ActivityFeed
          context={context}
          filters={filters}
          view={view}
          record={record}
          selected={open}
          actions={actions}
          onOpen={(activity) => setOpen(activity.id)}
          headingLevel={3}
          label={`Activity on ${name}`}
          empty={
            <EmptyState
              title={type ? 'Nothing of this type yet' : 'Nothing logged yet'}
            >
              {type
                ? 'Choose All to see everything on this record.'
                : `Calls, meetings, notes and files on ${name} will appear here.`}
            </EmptyState>
          }
        />
      </div>
      {open && (
        <ActivityPanel
          key={open}
          context={context}
          id={open}
          actions={actions}
          logAnother={
            canWrite
              ? (kind) => {
                  setOpen(undefined);
                  setAdding(kind);
                }
              : undefined
          }
          close={() => setOpen(undefined)}
        />
      )}
      {adding === 'SUMMARY' ? (
        <ConversationSummaryDialog
          context={context}
          record={record}
          revision={revision}
          close={() => setAdding(null)}
        />
      ) : adding === 'TASK' || adding === 'TAG' ? (
        <ActivityForm
          context={context}
          record={record}
          kind={adding}
          returnFocus={addId(adding)}
          close={() => setAdding(null)}
        />
      ) : (
        adding && (
          <LogActivityDrawer
            context={context}
            kind={adding}
            record={named}
            returnFocus={addId(adding)}
            close={() => setAdding(null)}
          />
        )
      )}
      {dialogs}
    </section>
  );
}

function Composer({
  context,
  name,
  add,
}: {
  context: CollaborationContext;
  name: string;
  add: (kind: Adding) => void;
}) {
  const summaryAccess = useQuery(summaryAccessOptions(context));
  const button = (kind: LogKind | 'TASK', label: string) => (
    <Button
      id={addId(kind)}
      size="sm"
      variant="ghost"
      onClick={() => add(kind)}
    >
      <KindMark kind={kind} size="sm" />
      {label}
    </Button>
  );
  return (
    <div className="record-composer">
      <button
        id={addId('NOTE')}
        type="button"
        className="record-composer-note"
        aria-label="Add note"
        onClick={() => add('NOTE')}
      >
        Write a note about {name}…
      </button>
      <div className="record-composer-actions">
        {button('CALL', 'Log call')}
        {button('MEETING', 'Log meeting')}
        {button('TASK', 'Add task')}
        {button('FILE', 'Upload file')}
        <Menu>
          <MenuTrigger asChild>
            <Button
              id={addId('TAG')}
              size="icon"
              variant="ghost"
              aria-label="More ways to add"
            >
              <Ellipsis size={16} aria-hidden="true" />
            </Button>
          </MenuTrigger>
          <MenuContent align="end">
            <MenuItem onSelect={() => add('TAG')}>Add tag</MenuItem>
            {summaryAccess.isSuccess && summaryAccess.data.available && (
              <MenuItem id={addId('SUMMARY')} onSelect={() => add('SUMMARY')}>
                Summarize conversation
              </MenuItem>
            )}
          </MenuContent>
        </Menu>
      </div>
    </div>
  );
}

/** Open tasks on the record, soonest first, each one click from done. */
function UpNext({
  context,
  record,
  format,
}: {
  context: CollaborationContext;
  record: ActivityRecord;
  format: RegionalFormat;
}) {
  const client = useQueryClient();
  const query = useQuery(upNextOptions(context, record));
  const data = currentData(query);
  const canWrite = context.access.permissions.includes('activities.write');
  const change = useMutation({
    mutationFn: ({
      task,
      completed,
    }: {
      task: ActivityView;
      completed: boolean;
    }) =>
      updateActivity(context, task.id, {
        kind: 'TASK',
        revision: task.revision,
        completed,
      }),
    onSuccess: async ({ activity }, { completed }) => {
      await refreshCrm(client, context);
      if (completed)
        toast.success('Task completed', {
          description: activity.title,
          action: {
            label: 'Undo',
            onClick: () => change.mutate({ task: activity, completed: false }),
          },
        });
    },
    onError: (error) => {
      toast.error(error.message);
      refreshAfterConflict(client, context, error);
    },
  });
  if (!data?.activities.length) return null;
  const today = zonedDay(new Date().toISOString(), format.timeZone);
  return (
    <section className="record-up-next" aria-labelledby="record-up-next">
      <header>
        <h3 id="record-up-next">Up next</h3>
        <span>
          {data.total === 1
            ? '1 open task'
            : `${format.number(data.total)} open tasks`}
        </span>
        <Link to="/tasks" search={{ scope: 'all' }}>
          Open in Tasks
        </Link>
      </header>
      <ul>
        {data.activities.map((task) => {
          const overdue = task.dueDate !== null && task.dueDate < today;
          return (
            <li key={task.id}>
              {canWrite && (
                <button
                  type="button"
                  className="record-up-next-check"
                  aria-label={`Complete task ${task.title}`}
                  disabled={change.isPending}
                  onClick={() => change.mutate({ task, completed: true })}
                >
                  <Check size={12} aria-hidden="true" />
                </button>
              )}
              <Link to="/tasks" search={{ scope: 'all', task: task.id }}>
                {task.title}
              </Link>
              {task.priority === 'HIGH' && <Badge tone="warning">High</Badge>}
              {task.dueDate && (
                <span data-overdue={overdue}>
                  {overdue ? 'Overdue · was due ' : 'Due '}
                  {format.day(task.dueDate, {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })}
                </span>
              )}
              {task.assignee && <Avatar size="sm" name={task.assignee.name} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function PinnedNote({
  context,
  record,
  format,
  unpin,
  edit,
}: {
  context: CollaborationContext;
  record: ActivityRecord;
  format: RegionalFormat;
  unpin: ((activity: ActivityView, pinned: boolean) => void) | undefined;
  edit: ((activity: ActivityView) => void) | undefined;
}) {
  const query = useQuery(pinnedNoteOptions(context, record));
  const note = currentData(query)?.activities[0];
  if (!note) return null;
  return (
    <section className="record-pinned" aria-labelledby="record-pinned">
      <header>
        <Pin size={14} aria-hidden="true" />
        <h3 id="record-pinned">Pinned note · {note.title}</h3>
        <span>
          {authorName(note, context.access.membershipId)} ·{' '}
          {format.day(zonedDay(note.occurredAt, format.timeZone), {
            day: 'numeric',
            month: 'short',
          })}
        </span>
      </header>
      <p>{note.body}</p>
      {(unpin || edit) && (
        <div className="record-pinned-actions">
          {edit && (
            <Button size="sm" variant="ghost" onClick={() => edit(note)}>
              Edit note
            </Button>
          )}
          {unpin && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => unpin(note, false)}
            >
              Unpin
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
