import { useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  LEAD_STATUS_LABELS,
  MAX_LEAD_HISTORY,
  type LeadHistory as History,
} from '@crm/contracts';
import { Button, Skeleton, StatusMessage } from '@crm/ui';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { useRegionalFormat } from '../settings/use-regional-format';
import { leadHistoryOptions } from './leads-api';
import './leads.css';

type Change = History['changes'][number];

/** What moved the lead, when a member did not move it by hand. */
const CAUSES: Partial<Record<Change['cause'], string>> = {
  ACTIVITY: 'after a call or meeting',
  REOPEN: 'scheduled reopen',
};

/** "Attempting → Disqualified · by Priya Novak · Bad timing" */
function describe(change: Change): string {
  const move = change.from
    ? `${LEAD_STATUS_LABELS[change.from]} → ${LEAD_STATUS_LABELS[change.to]}`
    : `Added as ${LEAD_STATUS_LABELS[change.to]}`;
  // A scheduled reopen names who set the date on the move that disqualified.
  const actor =
    change.cause !== 'REOPEN' && change.actorName
      ? `by ${change.actorName}`
      : null;
  return [move, CAUSES[change.cause], actor, change.reason?.name]
    .filter(Boolean)
    .join(' · ');
}

/** Every status move of one lead, newest first. */
export function LeadHistory({
  context,
  leadId,
}: {
  context: CollaborationContext;
  leadId: string;
}) {
  const heading = useId();
  const format = useRegionalFormat();
  const query = useQuery(leadHistoryOptions(context, leadId));
  const changes = query.data?.changes;
  return (
    <section className="lead-history" aria-labelledby={heading}>
      <h2 id={heading}>Status history</h2>
      {query.isPending ? (
        <Skeleton className="lead-history-loading" />
      ) : query.isError ? (
        <StatusMessage
          tone="error"
          title="Unable to load the status history"
          action={
            <Button variant="secondary" onClick={() => void query.refetch()}>
              Try again
            </Button>
          }
        >
          {query.error.message}
        </StatusMessage>
      ) : !changes?.length ? (
        <p className="lead-muted">No status changes yet.</p>
      ) : (
        <>
          <ol className="lead-history-list" aria-labelledby={heading}>
            {changes.map((change) => (
              <li key={change.id}>
                <span>{describe(change)}</span>
                <time dateTime={change.at}>{format.date(change.at)}</time>
              </li>
            ))}
          </ol>
          {changes.length >= MAX_LEAD_HISTORY && (
            <p className="lead-muted">
              Showing the latest {MAX_LEAD_HISTORY} changes.
            </p>
          )}
        </>
      )}
    </section>
  );
}
