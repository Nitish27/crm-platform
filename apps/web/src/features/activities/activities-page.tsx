import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { ChevronDown } from 'lucide-react';
import {
  Button,
  EmptyState,
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from '@crm/ui';
import { currentData } from '../../app/current-data';
import { PageHeader } from '../../app/components/page-header';
import { useSearchInput } from '../../app/use-search-input';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { useRegionalFormat } from '../settings/use-regional-format';
import { TaskDrawer } from '../tasks/task-drawer';
import { ActivityFeed } from './activity-feed';
import { ActivityToolbar } from './activity-filters';
import { KindMark } from './activity-kinds';
import { ActivityPanel } from './activity-panel';
import {
  feedQuery,
  parseActivitySearch,
  type ActivitySearch,
} from './activity-search';
import { activityCountsOptions, type FeedFilters } from './api';
import { LogActivityDrawer, type LogKind } from './log-activity-drawer';
import { useActivityActions } from './use-activity-actions';

const LOG_ID = 'activity-log';
const logItems: [LogKind, string][] = [
  ['CALL', 'Log a call'],
  ['MEETING', 'Log a meeting'],
  ['NOTE', 'Add a note'],
  ['FILE', 'Upload a file'],
];

export function ActivitiesPage() {
  return (
    <CollaborationAccess permission="activities.read">
      {(context) => <Activities context={context} />}
    </CollaborationAccess>
  );
}

function Activities({ context }: { context: CollaborationContext }) {
  const navigate = useNavigate();
  const search = parseActivitySearch(useSearch({ strict: false }));
  const format = useRegionalFormat();
  const { input, setInput, search: q } = useSearchInput();
  const [logging, setLogging] = useState<LogKind | null>(null);
  const [addingTask, setAddingTask] = useState(false);
  const go = (next: {
    [Key in keyof ActivitySearch]?: ActivitySearch[Key] | undefined;
  }) =>
    void navigate({
      to: '.',
      // From the newest address, as two quick choices can share one drawing.
      search: (latest: object) => parseActivitySearch({ ...latest, ...next }),
      replace: true,
      resetScroll: false,
    });
  const filters: FeedFilters = {
    ...feedQuery(search, format.timeZone, new Date()),
    ...(q ? { q } : {}),
  };
  const counts = useQuery(activityCountsOptions(context, filters));
  const { actions, dialogs } = useActivityActions(context, {
    leave: () => go({ activity: undefined }),
  });
  const canWrite = context.access.permissions.includes('activities.write');
  const filtered = Boolean(
    q ||
    search.type ||
    search.people ||
    search.record ||
    search.period ||
    search.outcome,
  );

  return (
    <div className="activity-page">
      <PageHeader
        title="Activity"
        description="Calls, meetings, notes and files your team logged on customers."
        actions={
          canWrite && (
            <Menu>
              <MenuTrigger asChild>
                <Button id={LOG_ID}>
                  Log activity <ChevronDown size={16} aria-hidden="true" />
                </Button>
              </MenuTrigger>
              <MenuContent align="end">
                {logItems.map(([kind, label]) => (
                  <MenuItem key={kind} onSelect={() => setLogging(kind)}>
                    <KindMark kind={kind} size="sm" />
                    {label}
                  </MenuItem>
                ))}
                <MenuSeparator />
                <MenuItem onSelect={() => setAddingTask(true)}>
                  <KindMark kind="TASK" size="sm" />
                  Add a task
                </MenuItem>
              </MenuContent>
            </Menu>
          )
        }
      />
      <ActivityToolbar
        context={context}
        search={search}
        counts={currentData(counts)?.counts}
        locale={format.locale}
        input={input}
        setInput={setInput}
        go={go}
      />
      <ActivityFeed
        context={context}
        filters={filters}
        view={search.view ?? 'compact'}
        selected={search.activity}
        actions={actions}
        onOpen={(activity) => go({ activity: activity.id })}
        label="Activity"
        empty={
          filtered ? (
            <EmptyState
              title="No activity matches these filters"
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setInput('');
                    go({
                      type: undefined,
                      people: undefined,
                      record: undefined,
                      period: undefined,
                      outcome: undefined,
                    });
                  }}
                >
                  Clear filters
                </Button>
              }
            >
              Try another person, type or time, or clear the filters.
            </EmptyState>
          ) : (
            <EmptyState title="No activity yet">
              Calls, meetings and notes logged on any lead, contact, company or
              deal appear here for the whole team.
            </EmptyState>
          )
        }
      />
      {search.activity && (
        <ActivityPanel
          key={search.activity}
          context={context}
          id={search.activity}
          actions={actions}
          logAnother={
            canWrite
              ? (kind) => {
                  go({ activity: undefined });
                  setLogging(kind);
                }
              : undefined
          }
          close={() => go({ activity: undefined })}
        />
      )}
      {logging && (
        <LogActivityDrawer
          context={context}
          kind={logging}
          returnFocus={LOG_ID}
          close={() => setLogging(null)}
        />
      )}
      {addingTask && (
        <TaskDrawer
          context={context}
          today={undefined}
          returnFocus={LOG_ID}
          close={() => setAddingTask(false)}
          openTask={(task) =>
            void navigate({ to: '/tasks', search: { scope: 'all', task } })
          }
        />
      )}
      {dialogs}
    </div>
  );
}
