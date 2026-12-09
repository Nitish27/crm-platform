import { Link } from '@tanstack/react-router';
import { PLATFORM_REASON_LABELS, type PlatformOverview } from '@crm/contracts';
import { useRegionalFormat } from '../settings/use-regional-format';

export function PlatformActivity({
  activity,
  allWorkspaces = false,
}: {
  activity: PlatformOverview['activity'];
  allWorkspaces?: boolean;
}) {
  const format = useRegionalFormat();
  return (
    <section className="platform-panel" aria-labelledby="platform-activity">
      <h2 id="platform-activity">Recent operator activity</h2>
      {activity.length ? (
        <ul className="platform-list">
          {activity.map((event) => (
            <li key={event.id}>
              <div>
                <strong>{event.label}</strong>
                {allWorkspaces && (
                  <Link
                    to="/platform/workspaces/$organizationId"
                    params={{ organizationId: event.organizationId }}
                  >
                    {event.workspaceName}
                  </Link>
                )}
                <span className="platform-muted">
                  {event.actor}
                  {event.reason
                    ? ' · ' + PLATFORM_REASON_LABELS[event.reason]
                    : ''}
                </span>
              </div>
              <time className="platform-muted" dateTime={event.createdAt}>
                {format.date(event.createdAt)}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <p className="platform-muted">No operator actions recorded.</p>
      )}
    </section>
  );
}

export function PlatformQueues({
  queues,
}: {
  queues: PlatformOverview['queues'];
}) {
  const { number } = useRegionalFormat();
  const rows = [
    ['Workflow runs', queues.workflows],
    ['Scheduled reports', queues.reports],
    ['Email deliveries', queues.mail],
    ['Webhook deliveries', queues.webhooks],
  ] as const;
  return (
    <section className="platform-panel" aria-labelledby="platform-queues">
      <h2 id="platform-queues">Background operations</h2>
      <table className="platform-table">
        <thead>
          <tr>
            <th scope="col">Operation</th>
            <th scope="col">Pending</th>
            <th scope="col">Needs attention</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, count]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{number(count.pending)}</td>
              <td>{number(count.attention)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
