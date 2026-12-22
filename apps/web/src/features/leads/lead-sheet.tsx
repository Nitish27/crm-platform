import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Phone, Plus } from 'lucide-react';
import { isOpenLeadStatus, type LeadView } from '@crm/contracts';
import {
  Button,
  Dialog,
  DialogDescription,
  DialogTitle,
  SheetContent,
  Skeleton,
} from '@crm/ui';
import { currentData } from '../../app/current-data';
import { leadOptions } from '../crm/queries';
import { leadName } from './lead-format';
import { LeadNextStep, LeadOwner, LeadWait } from './lead-parts';
import { LeadStatusBadge, LeadStatusPath } from './lead-status';
import { leadButtonId, useLeadInbox } from './use-lead-inbox';

export type LeadSheetActions = {
  logCall: (lead: LeadView) => void;
  addTask: (lead: LeadView) => void;
  convert: (lead: LeadView) => void;
};

/** One lead beside the list or board, as a task opens beside the Tasks board. */
export function LeadSheet({
  id,
  close,
  actions,
}: {
  id: string;
  close: () => void;
  actions: LeadSheetActions;
}) {
  const { context, canUpdate, move, disqualify, format } = useLeadInbox();
  const query = useQuery(leadOptions(context, id));
  const lead = currentData(query)?.lead;
  const { permissions } = context.access;
  const logs = permissions.includes('activities.write');
  const open = lead ? isOpenLeadStatus(lead.status) : false;
  return (
    <Dialog open onOpenChange={(next) => !next && close()}>
      <SheetContent
        side="right"
        closeLabel="Close lead"
        className="lead-sheet"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          (
            document.getElementById(leadButtonId(id)) ??
            document.querySelector<HTMLElement>('#main h1')
          )?.focus();
        }}
      >
        <header className="ui-sheet-header">
          <DialogTitle>
            {lead
              ? leadName(lead)
              : query.isPending
                ? 'Loading lead'
                : 'Lead unavailable'}
          </DialogTitle>
          <DialogDescription>
            {lead
              ? [lead.title, lead.companyName].filter(Boolean).join(' · ') ||
                'No job title or company yet.'
              : query.isPending
                ? 'One moment.'
                : (query.error?.message ?? 'It may have been removed.')}
          </DialogDescription>
        </header>
        <div className="ui-sheet-body lead-sheet-body">
          {!lead ? (
            query.isPending && <Skeleton className="lead-card-loading" />
          ) : (
            <>
              <div className="lead-sheet-status">
                {open || lead.status === 'CONVERTED' ? (
                  <LeadStatusPath status={lead.status} size="compact" />
                ) : (
                  <LeadStatusBadge status={lead.status} />
                )}
              </div>
              <div className="lead-sheet-actions">
                {logs && open && (
                  <Button size="sm" onClick={() => actions.logCall(lead)}>
                    <Phone size={15} aria-hidden="true" /> Log call
                  </Button>
                )}
                {logs && open && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => actions.addTask(lead)}
                  >
                    <Plus size={15} aria-hidden="true" /> Add task
                  </Button>
                )}
                {canUpdate && open && lead.status !== 'QUALIFIED' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => move([lead], 'QUALIFIED')}
                  >
                    Mark qualified
                  </Button>
                )}
                {lead.status === 'QUALIFIED' &&
                  permissions.includes('leads.convert') && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => actions.convert(lead)}
                    >
                      Convert
                    </Button>
                  )}
                {canUpdate && open && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => disqualify([lead], leadButtonId(lead.id))}
                  >
                    Disqualify
                  </Button>
                )}
                {canUpdate && lead.status === 'DISQUALIFIED' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => move([lead], 'NEW')}
                  >
                    Reopen
                  </Button>
                )}
              </div>
              <dl className="lead-sheet-facts">
                <div>
                  <dt>{open ? 'Waiting or last touch' : 'Status'}</dt>
                  <dd>
                    <LeadWait lead={lead} />
                  </dd>
                </div>
                {open && (
                  <div>
                    <dt>Next step</dt>
                    <dd>
                      <LeadNextStep lead={lead} />
                      {!lead.nextTask && lead.status === 'NEW' && (
                        <span className="lead-muted">None yet</span>
                      )}
                    </dd>
                  </div>
                )}
                <div>
                  <dt>Email</dt>
                  <dd>
                    {lead.email ? (
                      <a href={`mailto:${lead.email}`}>{lead.email}</a>
                    ) : (
                      <span className="lead-muted">Not recorded</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Phone</dt>
                  <dd>
                    {lead.phone ? (
                      <a href={`tel:${lead.phone}`}>{lead.phone}</a>
                    ) : (
                      <span className="lead-muted">Not recorded</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Source</dt>
                  <dd>
                    {lead.source || <span className="lead-muted">None</span>}
                  </dd>
                </div>
                <div>
                  <dt>Owner</dt>
                  <dd>
                    <LeadOwner lead={lead} />
                  </dd>
                </div>
                <div>
                  <dt>Added</dt>
                  <dd>{format.date(lead.createdAt)}</dd>
                </div>
              </dl>
            </>
          )}
        </div>
        {lead && (
          <footer className="ui-sheet-footer">
            <Button asChild variant="secondary">
              <Link to="/leads/$leadId" params={{ leadId: lead.id }}>
                Open full page
              </Link>
            </Button>
          </footer>
        )}
      </SheetContent>
    </Dialog>
  );
}
