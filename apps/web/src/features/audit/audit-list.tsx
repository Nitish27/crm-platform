import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@crm/ui';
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
      <TableContainer label="Activity events">
        <Table className="audit-table">
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Person</TableHead>
              <TableHead>Resource</TableHead>
              <TableHead>Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {events.map((event) => (
              <TableRow key={event.id}>
                <TableCell>
                  <time dateTime={event.createdAt}>
                    {format.date(event.createdAt)}
                  </time>
                </TableCell>
                <TableCell>{event.actionLabel}</TableCell>
                <TableCell>{event.actor.name}</TableCell>
                <TableCell>{event.resource.label}</TableCell>
                <TableCell>
                  {event.details.length ? event.details.join(' · ') : '—'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </>
  );
}
