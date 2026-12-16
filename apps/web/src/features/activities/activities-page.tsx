import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, SelectField, StatusMessage } from '@crm/ui';
import {
  ACTIVITY_LABELS,
  activityKindSchema,
  type ActivityKind,
  type ActivityRecord,
} from '@crm/contracts';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import {
  DirectoryError,
  DirectoryPaging,
  DirectorySearch,
} from '../collaboration/directory-controls';
import { useDirectoryState } from '../collaboration/directory-state';
import { useRegionalFormat } from '../settings/use-regional-format';
import { ActivityForm } from './activity-form';
import { ActivityFileDialog } from './activity-file-dialog';
import { ActivityItem } from './activity-item';
import { activityOptions, summaryAccessOptions } from './api';
import { ConversationSummaryDialog } from './conversation-summary-dialog';

const addLabel = {
  NOTE: 'Add note',
  TASK: 'Add task',
  TAG: 'Add tag',
  FILE: 'Upload file',
} as const;

export function ActivitiesPage() {
  return (
    <CollaborationAccess permission="activities.read">
      {(context) => (
        <div className="collaboration-page crm-page">
          <PageHeader
            title="Activity"
            description={`Browse activity on CRM records in ${context.organizationName}.`}
          />
          <ActivityFeed context={context} />
        </div>
      )}
    </CollaborationAccess>
  );
}

export function RecordTimeline({
  context,
  record,
  revision,
}: {
  context: CollaborationContext;
  record: ActivityRecord;
  revision: number;
}) {
  const [adding, setAdding] = useState<
    'NOTE' | 'TASK' | 'TAG' | 'FILE' | 'SUMMARY' | null
  >(null);
  const summaryAccess = useQuery(summaryAccessOptions(context));
  return (
    <section
      className="activity-timeline"
      aria-labelledby="record-activity-heading"
    >
      <header className="activity-timeline-header">
        <h2 id="record-activity-heading">Activity timeline</h2>
        {context.access.permissions.includes('activities.write') && (
          <div className="activity-actions">
            {(['TASK', 'NOTE', 'TAG', 'FILE'] as const).map((kind) => (
              <Button
                key={kind}
                id={`activity-add-${kind}`}
                size="sm"
                variant="secondary"
                onClick={() => setAdding(kind)}
              >
                {addLabel[kind]}
              </Button>
            ))}
            {summaryAccess.isSuccess && summaryAccess.data.available && (
              <Button
                id="activity-add-summary"
                size="sm"
                variant="secondary"
                onClick={() => setAdding('SUMMARY')}
              >
                Summarize conversation
              </Button>
            )}
          </div>
        )}
      </header>
      <ActivityFeed context={context} record={record} />
      {adding === 'FILE' ? (
        <ActivityFileDialog
          context={context}
          record={record}
          close={() => setAdding(null)}
        />
      ) : adding === 'SUMMARY' ? (
        <ConversationSummaryDialog
          context={context}
          record={record}
          revision={revision}
          close={() => setAdding(null)}
        />
      ) : (
        adding && (
          <ActivityForm
            context={context}
            record={record}
            kind={adding}
            returnFocus={`activity-add-${adding}`}
            close={() => setAdding(null)}
          />
        )
      )}
    </section>
  );
}

function ActivityFeed({
  context,
  record,
}: {
  context: CollaborationContext;
  record?: ActivityRecord;
}) {
  const state = useDirectoryState();
  const format = useRegionalFormat();
  const [kind, setKind] = useState<ActivityKind>();
  const result = useQuery(
    activityOptions(context, {
      q: state.search,
      cursor: state.cursor,
      record,
      kind,
    }),
  );
  const title = record ? 'Activity timeline' : 'Activities';

  return (
    <>
      <DirectorySearch
        id="search-activities"
        label="Search activities"
        state={state}
      />
      <div className="crm-directory-filters">
        <SelectField
          label="Activity type"
          id="activity-kind"
          value={kind ?? ''}
          onChange={(event) => {
            const next = activityKindSchema.safeParse(event.target.value);
            state.first();
            setKind(next.success ? next.data : undefined);
          }}
        >
          <option value="">All activities</option>
          {activityKindSchema.options.map((value) => (
            <option value={value} key={value}>
              {ACTIVITY_LABELS[value]}
            </option>
          ))}
        </SelectField>
      </div>
      {result.isPending ? (
        <PageSkeleton />
      ) : result.isError ? (
        <DirectoryError
          error={result.error}
          retry={() => (state.cursor ? state.first() : void result.refetch())}
        />
      ) : (
        <>
          <p className="workspace-result-count" role="status">
            {result.data.total}{' '}
            {result.data.total === 1 ? 'activity' : 'activities'}
          </p>
          {result.data.activities.length ? (
            <ol className="activity-list" aria-label={title}>
              {result.data.activities.map((activity) => (
                <ActivityItem
                  key={activity.id}
                  context={context}
                  activity={activity}
                  showRecord={!record}
                  displayTime={format.date}
                />
              ))}
            </ol>
          ) : (
            <StatusMessage title="No activities found">
              Add an activity from a CRM record or change your filters.
            </StatusMessage>
          )}
          {(result.data.nextCursor || state.page > 1) && (
            <DirectoryPaging
              state={state}
              nextCursor={result.data.nextCursor}
              label={title}
            />
          )}
        </>
      )}
    </>
  );
}
