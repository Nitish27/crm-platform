import type { AuditEvent } from '@crm/contracts';
import { useRegionalFormat } from '../settings/use-regional-format';

export function AuditList({
  events,
  workspace,
}: {
  events: AuditEvent[];
  workspace?: { timeZone: string; defaultLocale: string } | undefined;
}) {
  const format = useRegionalFormat(workspace);
  if (!events.length)
    return <p className="audit-empty">No activity matches these filters.</p>;
  return (
    <>
      <p className="audit-timezone">
        Times shown in {format.timeZone.replaceAll('_', ' ')}.
      </p>
      <div
        className="collaboration-table-scroll"
        role="region"
        aria-label="Activity events"
        tabIndex={0}
      >
        <table className="collaboration-table audit-table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Action</th>
              <th scope="col">Person</th>
              <th scope="col">Resource</th>
              <th scope="col">Details</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id}>
                <td>
                  <time dateTime={event.createdAt}>
                    {format.date(event.createdAt)}
                  </time>
                </td>
                <td>{event.actionLabel}</td>
                <td>{event.actor.name}</td>
                <td>{event.resource.label}</td>
                <td>
                  {event.details.length ? event.details.join(' · ') : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
