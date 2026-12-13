import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  Badge,
  Button,
  InfoTip,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@crm/ui';
import {
  DASHBOARD_ATTENTION_LIMIT,
  DASHBOARD_RECORDS_LIMIT,
  salesSignalSchema,
  type DashboardAttention,
} from '@crm/contracts';
import { currentData } from '../../app/current-data';
import { ActivityForm } from '../activities/activity-form';
import { DealForm } from '../crm/deal-form';
import { OwnerDialog } from '../crm/record-owner';
import { attentionOptions } from './dashboard-api';
import { amountFormat } from './dashboard-format';
import { signals, signalText } from './signals';
import { useDashboard } from './use-dashboard';
import { Empty, Widget, WidgetData } from './widget';

type Item = DashboardAttention['items'][number];
type Fix = NonNullable<(typeof signals)[Item['signals'][number]]['fix']>;

export function AttentionWidget() {
  const { context, filters, format, signal, showSignal } = useDashboard();
  const [limit, setLimit] = useState(DASHBOARD_ATTENTION_LIMIT);
  const [open, setOpen] = useState<{ deal: Item['deal']; form: Fix['form'] }>();
  const attention = useQuery(attentionOptions(context, filters, signal, limit));
  const close = () => setOpen(undefined);
  // Refused access also closes a form that still shows the deal.
  const deal = currentData(attention) && open?.deal;
  const choose = (next: typeof signal) => {
    setLimit(DASHBOARD_ATTENTION_LIMIT);
    showSignal(next);
  };
  return (
    <Widget
      id="attention"
      title="Deals that need attention"
      info={
        <InfoTip label="Why a deal is listed">
          Open deals with a passed or missing close date, an overdue task, no
          value, no owner, or no change in 14 days. Fixed rules, applied to the
          deals you can read. Deals in every currency are listed unless you
          choose one.
        </InfoTip>
      }
      actions={
        <Link to="/deals" className="dash-more">
          Open board
        </Link>
      }
    >
      <WidgetData
        query={attention}
        loading="deals that need attention"
        height={360}
      >
        {(data) => {
          const any = Object.values(data.counts).some(Boolean);
          if (!any && !signal)
            return <Empty>None of these open deals need attention.</Empty>;
          return (
            <>
              <div
                className="dash-chips"
                role="group"
                aria-label="Reason for attention"
              >
                <Chip pressed={!signal} onClick={() => choose(undefined)}>
                  All reasons
                </Chip>
                {salesSignalSchema.options
                  .filter((key) => data.counts[key] || key === signal)
                  .sort((a, b) => data.counts[b] - data.counts[a])
                  .map((key) => (
                    <Chip
                      key={key}
                      pressed={signal === key}
                      onClick={() => choose(signal === key ? undefined : key)}
                    >
                      {signals[key].label}{' '}
                      <span>{format.number(data.counts[key])}</span>
                    </Chip>
                  ))}
              </div>
              {data.items.length ? (
                <AttentionTable
                  items={data.items}
                  preferred={signal}
                  openForm={(deal, form) => setOpen({ deal, form })}
                />
              ) : (
                <Empty>No open deals have this reason now.</Empty>
              )}
              {data.total > data.items.length && (
                <div className="dash-footer">
                  <p>
                    Showing {data.items.length} of {format.number(data.total)},
                    oldest close date first.
                  </p>
                  {data.items.length < DASHBOARD_RECORDS_LIMIT && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={attention.isFetching}
                      onClick={() => setLimit(DASHBOARD_RECORDS_LIMIT)}
                    >
                      Show more
                    </Button>
                  )}
                </div>
              )}
            </>
          );
        }}
      </WidgetData>
      {deal && open.form === 'deal' && (
        <DealForm
          context={context}
          deal={deal}
          pipeline={{ ...deal.pipeline, stages: [deal.stage] }}
          stageId={deal.stage.id}
          returnFocus={`dashboard-fix-${deal.id}`}
          close={close}
        />
      )}
      {deal && open.form === 'task' && (
        <ActivityForm
          context={context}
          kind="TASK"
          record={{ kind: 'deal', id: deal.id }}
          returnFocus={`dashboard-fix-${deal.id}`}
          close={close}
        />
      )}
      {deal && open.form === 'owner' && (
        <OwnerDialog
          context={context}
          kind="deal"
          id={deal.id}
          owner={deal.owner}
          revision={deal.revision}
          returnFocus={`dashboard-fix-${deal.id}`}
          close={close}
        />
      )}
    </Widget>
  );
}

function Chip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="dash-chip"
      aria-pressed={pressed}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function AttentionTable({
  items,
  preferred,
  openForm,
}: {
  items: Item[];
  preferred: Item['signals'][number] | undefined;
  openForm: (deal: Item['deal'], form: Fix['form']) => void;
}) {
  const { context, view, format, today } = useDashboard();
  const { permissions } = context.access;
  const can = {
    deal: permissions.includes('deals.update'),
    task: permissions.includes('activities.write'),
    owner:
      permissions.includes('crm.assign') &&
      permissions.includes('members.read'),
  };
  // On My work every owner is the same person.
  const showOwner = view !== 'mine' && permissions.includes('members.read');
  return (
    <TableContainer
      flush
      label="Deals that need attention"
      className="dash-table"
    >
      <Table className="dash-attention">
        <TableCaption>Deals that need attention</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Deal</TableHead>
            <TableHead align="end">Value</TableHead>
            <TableHead data-wide>Stage</TableHead>
            {showOwner && <TableHead data-wide>Owner</TableHead>}
            <TableHead>Why</TableHead>
            <TableHead>
              <span className="sr-only">Action</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map(({ deal, signals: found }) => {
            const fix = [
              ...(preferred && found.includes(preferred) ? [preferred] : []),
              ...found,
            ]
              .map((signal) => signals[signal].fix)
              .find((option) => option && can[option.form]);
            // Deals are often named after their company already.
            const company =
              deal.company && !deal.name.includes(deal.company.name)
                ? deal.company.name
                : '';
            return (
              <TableRow key={deal.id}>
                <TableHead scope="row">
                  <Link to="/deals/$dealId" params={{ dealId: deal.id }}>
                    {deal.name}
                  </Link>
                  <small>
                    {company}
                    <span data-narrow>
                      {[
                        ...(company ? [''] : []),
                        deal.stage.name,
                        ...(showOwner ? [deal.owner?.name ?? 'No owner'] : []),
                      ].join(' · ')}
                    </span>
                  </small>
                </TableHead>
                <TableCell align="end">
                  {deal.amount === null ? (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="sr-only">No value</span>
                    </>
                  ) : (
                    amountFormat(format.locale, deal.currency).short(
                      deal.amount,
                    )
                  )}
                </TableCell>
                <TableCell data-wide>{deal.stage.name}</TableCell>
                {showOwner && (
                  <TableCell data-wide>{deal.owner?.name ?? 'None'}</TableCell>
                )}
                <TableCell>
                  <div className="dash-reasons">
                    {found.map((signal) => (
                      <Badge key={signal} tone={signals[signal].tone}>
                        {signalText(signal, deal, today, format.locale)}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell align="end" className="dash-action">
                  {fix ? (
                    <Button
                      id={`dashboard-fix-${deal.id}`}
                      size="sm"
                      variant="ghost"
                      aria-label={`${fix.label}, ${deal.name}`}
                      onClick={() => openForm(deal, fix.form)}
                    >
                      {fix.label}
                    </Button>
                  ) : (
                    <Button asChild size="sm" variant="ghost">
                      <Link
                        to="/deals/$dealId"
                        params={{ dealId: deal.id }}
                        aria-label={`Open deal, ${deal.name}`}
                      >
                        Open deal
                      </Link>
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
