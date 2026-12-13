import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Badge, Person } from '@crm/ui';
import { ACTIVITY_LABELS } from '@crm/contracts';
import { activityOptions } from '../activities/api';
import { DirectoryRecordLink } from '../directory/record-link';
import { WorkspaceChecklist } from '../organizations/workspace-checklist';
import { Fact } from './pipeline-widget';
import { useDashboard } from './use-dashboard';
import { Empty, Widget, WidgetData } from './widget';
import { workspaceHomeOptions } from './workspace-home';

/** Owners and admins see who changed what. Others see recent record activity. */
export function ActivityWidget() {
  const { context, view } = useDashboard();
  const { permissions } = context.access;
  const own = view === 'mine' && permissions.includes('activities.read');
  return permissions.includes('audit.read') && !own ? (
    <AuditActivity />
  ) : (
    <RecordActivity />
  );
}

function AuditActivity() {
  const { context, format } = useDashboard();
  const home = useQuery(workspaceHomeOptions(context));
  return (
    <Widget
      id="activity"
      title="Recent activity"
      actions={
        <Link to="/settings/audit" className="dash-more">
          Audit history
        </Link>
      }
    >
      <WidgetData query={home} loading="recent activity">
        {({ activity }) =>
          activity.length ? (
            <ul className="dash-activity">
              {activity.map((event) => (
                <li key={event.id}>
                  <span>
                    {event.actionLabel}
                    <small>
                      {event.resource.label} · {event.actor.name}
                    </small>
                  </span>
                  <time dateTime={event.createdAt}>
                    {format.date(event.createdAt)}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No workspace activity yet.</Empty>
          )
        }
      </WidgetData>
    </Widget>
  );
}

function RecordActivity() {
  const { context, format } = useDashboard();
  const recent = useQuery(
    activityOptions(context, {
      q: '',
      cursor: undefined,
      record: undefined,
      kind: undefined,
      taskState: undefined,
      mine: false,
    }),
  );
  return (
    <Widget
      id="activity"
      title="Recent activity"
      actions={
        <Link to="/activities" className="dash-more">
          All activity
        </Link>
      }
    >
      <WidgetData query={recent} loading="recent activity">
        {({ activities }) =>
          activities.length ? (
            <ul className="dash-activity">
              {activities.slice(0, 5).map((item) => (
                <li key={item.id}>
                  <span>
                    {item.title}
                    <small>
                      {ACTIVITY_LABELS[item.kind]} ·{' '}
                      <DirectoryRecordLink record={item.record} />
                    </small>
                  </span>
                  <time dateTime={item.createdAt}>
                    {format.date(item.createdAt)}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No notes, tasks or files yet.</Empty>
          )
        }
      </WidgetData>
    </Widget>
  );
}

export function PeopleWidget() {
  const { context, format } = useDashboard();
  const home = useQuery(workspaceHomeOptions(context));
  return (
    <Widget
      id="people"
      title="People"
      actions={
        <Link to="/members" className="dash-more">
          Members
        </Link>
      }
    >
      <WidgetData query={home} loading="people">
        {({ memberCount, teamCount, pendingInvitationCount, people }) => (
          <>
            <dl className="dash-facts">
              {memberCount !== null && (
                <Fact label="Members" value={format.number(memberCount)} />
              )}
              {teamCount !== null && (
                <Fact label="Teams" value={format.number(teamCount)} />
              )}
              {pendingInvitationCount !== null && (
                <Fact
                  label="Invitations waiting"
                  value={format.number(pendingInvitationCount)}
                />
              )}
            </dl>
            <ul className="dash-people">
              {people.map(({ id, name, role }) => (
                <li key={id}>
                  <Person name={name} />
                  <Badge>{role}</Badge>
                </li>
              ))}
            </ul>
          </>
        )}
      </WidgetData>
    </Widget>
  );
}

export function SetupWidget() {
  const { context } = useDashboard();
  const home = useQuery(workspaceHomeOptions(context));
  return (
    <Widget id="setup" title="Workspace setup">
      <WidgetData query={home} loading="setup steps">
        {({ checklist }) => (
          <>
            <p className="dash-lead">
              {checklist.filter(({ status }) => status === 'complete').length}{' '}
              of {checklist.length} steps done. Skip any step you do not need.
            </p>
            <WorkspaceChecklist scope={context} items={checklist} />
          </>
        )}
      </WidgetData>
    </Widget>
  );
}
