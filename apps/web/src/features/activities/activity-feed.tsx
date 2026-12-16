import type { ReactNode } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Button, Skeleton, StatusMessage } from '@crm/ui';
import type { ActivityRecord, ActivityView } from '@crm/contracts';
import { currentData } from '../../app/current-data';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { useRegionalFormat } from '../settings/use-regional-format';
import { activityFeedOptions, type FeedFilters } from './api';
import { ActivityRow, type RowActions } from './activity-row';
import type { ActivityViewMode } from './activity-search';
import { dayLabels } from './activity-display';
import { zonedDay } from './activity-time';

function byDay(activities: ActivityView[], timeZone: string) {
  const days = new Map<string, ActivityView[]>();
  for (const activity of activities) {
    const day = zonedDay(activity.occurredAt, timeZone);
    days.set(day, [...(days.get(day) ?? []), activity]);
  }
  return [...days];
}

/** Entries grouped by the day they happened in the reader's time zone. */
export function ActivityFeed({
  context,
  filters,
  view,
  record,
  selected,
  actions,
  onOpen,
  empty,
  headingLevel = 2,
  label,
}: {
  context: CollaborationContext;
  filters: FeedFilters;
  view: ActivityViewMode;
  record?: ActivityRecord;
  selected?: string | undefined;
  actions: RowActions;
  onOpen: (activity: ActivityView) => void;
  /** Shown when nothing matches. */
  empty: ReactNode;
  headingLevel?: 2 | 3;
  label: string;
}) {
  const format = useRegionalFormat();
  const query = useInfiniteQuery(activityFeedOptions(context, filters));
  const data = currentData(query);
  const Heading = headingLevel === 2 ? 'h2' : 'h3';

  if (!data) {
    if (query.isError)
      return (
        <StatusMessage
          tone="error"
          title="Activity could not load"
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void query.refetch()}
            >
              Try again
            </Button>
          }
        >
          {query.error.message}
        </StatusMessage>
      );
    return (
      <div
        className="activity-feed"
        role="status"
        aria-label="Loading activity"
      >
        {[0, 1, 2, 3, 4].map((index) => (
          <Skeleton key={index} className="activity-row-loading" />
        ))}
      </div>
    );
  }

  const activities = data.pages.flatMap((page) => page.activities);
  const total = data.pages[0]?.total ?? 0;
  const today = zonedDay(new Date().toISOString(), format.timeZone);
  return (
    <div className="activity-feed" data-view={view}>
      <p className="activity-hidden" role="status">
        {total === 1 ? '1 entry' : `${format.number(total)} entries`}
      </p>
      {query.isError && (
        <StatusMessage tone="warning" title="This may be out of date">
          {query.error.message}
        </StatusMessage>
      )}
      {activities.length
        ? byDay(activities, format.timeZone).map(([day, entries]) => {
            const [heading, date] = dayLabels(day, today, format.locale);
            return (
              <section key={day} aria-label={heading} className="activity-day">
                <div className="activity-day-heading">
                  <Heading>{heading}</Heading>
                  {date && <span>{date}</span>}
                </div>
                <ol aria-label={`${label}, ${heading}`}>
                  {entries.map((activity) => (
                    <ActivityRow
                      key={activity.id}
                      activity={activity}
                      view={view}
                      record={record}
                      me={context.access.membershipId}
                      selected={selected === activity.id}
                      format={format}
                      actions={actions}
                      onOpen={onOpen}
                    />
                  ))}
                </ol>
              </section>
            );
          })
        : empty}
      {query.hasNextPage && (
        <Button
          className="activity-more"
          variant="secondary"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? 'Loading…' : 'Load older activity'}
        </Button>
      )}
    </div>
  );
}
