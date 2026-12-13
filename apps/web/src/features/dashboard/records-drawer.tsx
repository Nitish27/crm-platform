import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  Badge,
  Button,
  Dialog,
  DialogDescription,
  DialogTitle,
  SheetContent,
  Skeleton,
} from '@crm/ui';
import {
  LEAD_STATUS_LABELS,
  type DealView,
  type LeadView,
} from '@crm/contracts';
import { currentData } from '../../app/current-data';
import { recordsOptions, summaryOptions } from './dashboard-api';
import { amountFormat, dayOf, periodText, plural } from './dashboard-format';
import { useDashboard, type RecordsRequest } from './use-dashboard';

/** The records behind one number, found with that number's own rules. */
export function RecordsDrawer({
  request,
  returnFocus,
  close,
}: {
  request: RecordsRequest;
  returnFocus: HTMLElement | null;
  close: () => void;
}) {
  const { context, query, format } = useDashboard();
  const { set, stageId, source, from, to, horizon, owner } = request;
  const snapshot = set === 'open' || set === 'forecast';
  const records = useInfiniteQuery(
    recordsOptions(context, {
      ...query,
      ...(from && to ? { range: 'custom', from, to } : {}),
      ...(owner ? { owner } : {}),
      set,
      stageId,
      source,
      horizon,
    }),
  );
  const period = useQuery(summaryOptions(context, query)).data?.period;
  const pages = currentData(records)?.pages ?? [];
  const total = pages[0]?.total ?? 0;
  const description =
    request.description ??
    (snapshot
      ? 'As of now'
      : period
        ? periodText(period, format.locale)
        : 'In the selected period');
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <SheetContent
        side="right"
        closeLabel="Close records"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocus?.focus();
        }}
      >
        <header className="ui-sheet-header">
          <DialogTitle>{request.title}</DialogTitle>
          <DialogDescription>
            {description}
            {pages.length > 0 &&
              `. ${plural(format.locale, total, pages[0]?.kind === 'leads' ? 'lead' : 'deal')}`}
          </DialogDescription>
        </header>
        <div className="ui-sheet-body">
          {records.isPending ? (
            <div role="status" aria-label="Loading records">
              {Array.from({ length: 6 }, (_, index) => (
                <Skeleton key={index} className="dash-record-loading" />
              ))}
            </div>
          ) : !pages.length ? (
            <div className="dash-error" role="alert">
              <p>{records.error?.message}</p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void records.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : (
            <>
              {!total && (
                <p className="dash-empty">
                  These records have changed since the number was loaded. There
                  are none now.
                </p>
              )}
              <ul className="dash-records">
                {pages.flatMap((page) =>
                  page.kind === 'deals'
                    ? page.deals.map((deal) => (
                        <DealRecord key={deal.id} deal={deal} />
                      ))
                    : page.leads.map((lead) => (
                        <LeadRecord key={lead.id} lead={lead} />
                      )),
                )}
              </ul>
              {records.isFetchNextPageError && (
                <p className="dash-note" role="alert">
                  {records.error?.message}
                </p>
              )}
              {records.hasNextPage && (
                <Button
                  variant="secondary"
                  disabled={records.isFetchingNextPage}
                  onClick={() => void records.fetchNextPage()}
                >
                  {records.isFetchingNextPage ? 'Loading…' : 'Show more'}
                </Button>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Dialog>
  );
}

function DealRecord({ deal }: { deal: DealView }) {
  const { format, timeZone } = useDashboard();
  return (
    <li>
      <div>
        <Link to="/deals/$dealId" params={{ dealId: deal.id }}>
          {deal.name}
        </Link>
        <small>
          {[deal.company?.name, deal.stage.name, deal.owner?.name]
            .filter(Boolean)
            .join(' · ')}
        </small>
      </div>
      <div>
        <span>
          {deal.amount === null
            ? 'No value'
            : amountFormat(format.locale, deal.currency).full(deal.amount)}
        </span>
        <small>
          {deal.closedAt
            ? `Closed ${dayOf(deal.closedAt, timeZone, format.locale)}`
            : deal.expectedCloseDate
              ? `Due ${format.day(deal.expectedCloseDate, { dateStyle: 'medium' })}`
              : 'No close date'}
        </small>
      </div>
    </li>
  );
}

function LeadRecord({ lead }: { lead: LeadView }) {
  const { format, timeZone } = useDashboard();
  return (
    <li>
      <div>
        <Link to="/leads/$leadId" params={{ leadId: lead.id }}>
          {[lead.firstName, lead.lastName].filter(Boolean).join(' ')}
        </Link>
        <small>
          {[lead.companyName, lead.source, lead.owner?.name]
            .filter(Boolean)
            .join(' · ')}
        </small>
      </div>
      <div>
        <Badge>{LEAD_STATUS_LABELS[lead.status]}</Badge>
        <small>Added {dayOf(lead.createdAt, timeZone, format.locale)}</small>
      </div>
    </li>
  );
}
