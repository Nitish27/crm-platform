import type { ReactNode } from 'react';
import type { LeadView } from '@crm/contracts';
import {
  Button,
  Checkbox,
  Skeleton,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@crm/ui';
import { leadName } from './lead-format';
import {
  LeadMove,
  LeadNextStep,
  LeadOpen,
  LeadOwner,
  LeadSubline,
  LeadWait,
} from './lead-parts';
import { LeadStatusBadge } from './lead-status';
import { useLeadInbox } from './use-lead-inbox';

/** Leads in rows. On a phone, rows fold to the name, status and wait. */
export function LeadList({
  leads,
  loading,
  empty,
  selected,
  toggle,
  toggleAll,
  more,
}: {
  leads: LeadView[];
  loading: boolean;
  empty: ReactNode;
  selected: ReadonlyMap<string, LeadView>;
  toggle: (lead: LeadView) => void;
  toggleAll: (leads: LeadView[], on: boolean) => void;
  more?: { loading: boolean; load: () => void } | undefined;
}) {
  const { canUpdate, seesPeople } = useLeadInbox();
  if (loading)
    return (
      <div
        className="lead-list-loading"
        role="status"
        aria-label="Loading leads"
      >
        {[0, 1, 2, 3, 4].map((index) => (
          <Skeleton key={index} />
        ))}
      </div>
    );
  if (!leads.length) return <>{empty}</>;
  const all = leads.every((lead) => selected.has(lead.id));
  const some = !all && leads.some((lead) => selected.has(lead.id));
  return (
    <div className="lead-list">
      <TableContainer label="Leads">
        <Table className="lead-table">
          <TableCaption>Leads</TableCaption>
          <TableHeader>
            <TableRow>
              {canUpdate && (
                <TableHead data-size="check">
                  <Checkbox
                    aria-label="Select all shown leads"
                    checked={all}
                    indeterminate={some}
                    onCheckedChange={(value) => toggleAll(leads, value)}
                  />
                </TableHead>
              )}
              <TableHead>Lead</TableHead>
              <TableHead data-size="status">Status</TableHead>
              <TableHead data-size="wait">Waiting or last touch</TableHead>
              <TableHead data-size="next" data-wide>
                Next step
              </TableHead>
              <TableHead data-size="score" data-wide>
                Score
              </TableHead>
              {seesPeople && (
                <TableHead data-size="owner" data-wide>
                  Owner
                </TableHead>
              )}
              {canUpdate && (
                <TableHead data-size="move">
                  <span className="sr-only">Move</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {leads.map((lead) => (
              <TableRow
                key={lead.id}
                data-selected={selected.has(lead.id) || undefined}
              >
                {canUpdate && (
                  <TableCell data-size="check">
                    <Checkbox
                      aria-label={`Select ${leadName(lead)}`}
                      checked={selected.has(lead.id)}
                      onCheckedChange={() => toggle(lead)}
                    />
                  </TableCell>
                )}
                <TableCell>
                  <div className="lead-cell">
                    <LeadOpen lead={lead} />
                    <LeadSubline lead={lead} />
                    {/* Phones fold the wait under the name. */}
                    <div data-phone>
                      <LeadWait lead={lead} />
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <LeadStatusBadge status={lead.status} />
                </TableCell>
                <TableCell data-size="wait">
                  <LeadWait lead={lead} />
                </TableCell>
                <TableCell data-wide>
                  <LeadNextStep lead={lead} />
                </TableCell>
                <TableCell data-wide>
                  {lead.score ? (
                    <span className="lead-score">{lead.score.value}</span>
                  ) : (
                    <span className="lead-muted">–</span>
                  )}
                </TableCell>
                {seesPeople && (
                  <TableCell data-wide>
                    <LeadOwner lead={lead} />
                  </TableCell>
                )}
                {canUpdate && (
                  <TableCell data-size="move">
                    <LeadMove lead={lead} />
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {more && (
        <Button
          variant="secondary"
          className="lead-more"
          disabled={more.loading}
          onClick={more.load}
        >
          {more.loading ? 'Loading…' : 'Show more leads'}
        </Button>
      )}
    </div>
  );
}
