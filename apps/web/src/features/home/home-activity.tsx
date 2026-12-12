import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ACTIVITY_LABELS, type WorkspaceHome } from '@crm/contracts';
import { currentData } from '../../app/current-data';
import { activityOptions } from '../activities/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { DirectoryRecordLink } from '../directory/record-link';
import { HomeSection } from './home-section';

type Props = {
  context: CollaborationContext;
  home: WorkspaceHome;
  displayTime: (value: string) => string;
};

/** Owners and admins see who changed what. Others see recent record activity. */
export function HomeActivity(props: Props) {
  if (props.home.activityAvailable) return <AuditActivity {...props} />;
  return props.context.access.permissions.includes('activities.read') ? (
    <RecordActivity {...props} />
  ) : null;
}

function AuditActivity({ home, displayTime }: Props) {
  return (
    <HomeSection
      id="home-activity"
      title="Recent activity"
      link={<Link to="/settings/audit">Audit history</Link>}
    >
      {home.activity.length ? (
        <ul className="home-activity">
          {home.activity.map((event) => (
            <li key={event.id}>
              <span>
                <strong>{event.actor.name}</strong> · {event.actionLabel}
              </span>
              <small>
                {event.resource.label} ·{' '}
                <time dateTime={event.createdAt}>
                  {displayTime(event.createdAt)}
                </time>
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="home-empty">No workspace activity yet.</p>
      )}
    </HomeSection>
  );
}

function RecordActivity({ context, displayTime }: Props) {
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
  const items = currentData(recent)?.activities.slice(0, 5);
  if (!items) return null;
  return (
    <HomeSection
      id="home-activity"
      title="Recent activity"
      link={<Link to="/activities">All activity</Link>}
    >
      {items.length ? (
        <ul className="home-activity">
          {items.map((item) => (
            <li key={item.id}>
              <span>
                <strong>{item.title}</strong> · {ACTIVITY_LABELS[item.kind]}
              </span>
              <small>
                <DirectoryRecordLink record={item.record} /> ·{' '}
                <time dateTime={item.createdAt}>
                  {displayTime(item.createdAt)}
                </time>
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="home-empty">No notes, tasks or files yet.</p>
      )}
    </HomeSection>
  );
}
