import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
  LEAD_STATUS_LABELS,
  type LeadCounts,
  type LeadView,
  type OpenLeadStatus,
} from '@crm/contracts';
import { Avatar, Button, Skeleton } from '@crm/ui';
import { countText } from './lead-format';
import {
  LeadMove,
  LeadNextStep,
  LeadOpen,
  LeadSubline,
  LeadWait,
} from './lead-parts';
import { leadInboxOptions, type LeadInboxParams } from './leads-api';
import { useLeadInbox } from './use-lead-inbox';

/**
 * Open leads by status, side by side, or one column at a time on a phone.
 * Each column reads its own pages.
 */
export function LeadBoard({
  columns,
  params,
  counts,
}: {
  columns: OpenLeadStatus[];
  params: Omit<LeadInboxParams, 'status'>;
  counts: LeadCounts['statuses'] | undefined;
}) {
  const { format } = useLeadInbox();
  const [chosen, setChosen] = useState<OpenLeadStatus>();
  const [dragged, drag] = useState<LeadView | null>(null);
  const current = columns.find((status) => status === chosen) ?? columns[0];
  return (
    <>
      <div className="lead-board-tabs" role="group" aria-label="Column">
        {columns.map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={status === current}
            onClick={() => setChosen(status)}
          >
            {LEAD_STATUS_LABELS[status]}
            <strong>
              {counts ? countText(counts[status], format.locale) : '–'}
            </strong>
          </button>
        ))}
      </div>
      <div className="lead-board" role="region" aria-label="Lead board">
        {columns.map((status) => (
          <LeadColumn
            key={status}
            status={status}
            params={params}
            count={counts?.[status]}
            current={status === current}
            dragged={dragged}
            drag={drag}
          />
        ))}
      </div>
    </>
  );
}

function LeadColumn({
  status,
  params,
  count,
  current,
  dragged,
  drag,
}: {
  status: OpenLeadStatus;
  params: Omit<LeadInboxParams, 'status'>;
  count: number | undefined;
  current: boolean;
  dragged: LeadView | null;
  drag: (lead: LeadView | null) => void;
}) {
  const { context, format, move } = useLeadInbox();
  const query = useInfiniteQuery(
    leadInboxOptions(context, { ...params, status }),
  );
  const leads = query.data?.pages.flatMap((page) => page.leads) ?? [];
  const [over, setOver] = useState(false);
  const accepts = dragged !== null && dragged.status !== status;
  const title = LEAD_STATUS_LABELS[status];
  return (
    <section
      className="lead-column"
      aria-label={title}
      data-current={current}
      data-over={accepts && over}
      onDragOver={(event) => {
        if (!accepts) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setOver(false);
      }}
      onDrop={(event) => {
        if (!accepts) return;
        event.preventDefault();
        setOver(false);
        drag(null);
        move([dragged], status);
      }}
    >
      <header>
        <h2>{title}</h2>
        <span>
          {count === undefined ? '' : countText(count, format.locale)}
        </span>
      </header>
      {query.isPending ? (
        <Skeleton className="lead-card-loading" />
      ) : query.isError && !leads.length ? (
        <div className="lead-error" role="alert">
          <p>{query.error.message}</p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void query.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : leads.length ? (
        <ul className="lead-cards" aria-label={`${title} leads`}>
          {leads.map((lead) => (
            <LeadCard key={lead.id} lead={lead} dragged={dragged} drag={drag} />
          ))}
        </ul>
      ) : (
        <p className="lead-empty">No leads here.</p>
      )}
      {query.hasNextPage && (
        <Button
          size="sm"
          variant="ghost"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? 'Loading…' : 'Show more'}
          <span className="sr-only"> in {title}</span>
        </Button>
      )}
    </section>
  );
}

function LeadCard({
  lead,
  dragged,
  drag,
}: {
  lead: LeadView;
  dragged: LeadView | null;
  drag: (lead: LeadView | null) => void;
}) {
  const { canUpdate, seesPeople, readsActivities } = useLeadInbox();
  return (
    <li
      className="lead-card"
      draggable={canUpdate}
      data-dragged={dragged?.id === lead.id}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', lead.id);
        drag(lead);
      }}
      onDragEnd={() => drag(null)}
    >
      <div className="lead-card-title">
        <LeadOpen lead={lead} />
        <LeadMove lead={lead} />
      </div>
      <LeadSubline lead={lead} />
      <div className="lead-card-foot">
        {lead.status === 'NEW' || !readsActivities ? (
          <LeadWait lead={lead} />
        ) : (
          <LeadNextStep lead={lead} />
        )}
        {seesPeople && lead.owner && (
          <span title={lead.owner.name} className="lead-card-owner">
            <Avatar name={lead.owner.name} size="sm" />
            <span className="sr-only">Owner {lead.owner.name}</span>
          </span>
        )}
      </div>
    </li>
  );
}
