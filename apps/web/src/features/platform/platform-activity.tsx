import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@crm/ui';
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
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Operation</TableHead>
            <TableHead>Pending</TableHead>
            <TableHead>Needs attention</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(([label, count]) => (
            <TableRow key={label}>
              <TableHead scope="row">{label}</TableHead>
              <TableCell>{number(count.pending)}</TableCell>
              <TableCell>{number(count.attention)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
