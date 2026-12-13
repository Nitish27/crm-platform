import { useQuery } from '@tanstack/react-query';
import {
  BarList,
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
import type { DashboardComparison, DashboardLeadSet } from '@crm/contracts';
import { leadsOptions } from './dashboard-api';
import { amountFormat, percentText, plural } from './dashboard-format';
import { useDashboard } from './use-dashboard';
import { Empty, Widget, WidgetData } from './widget';

/** Names the time that the earlier numbers come from. */
const earlier: Record<DashboardComparison, string> = {
  period: 'in the previous period',
  month: 'a month earlier',
  quarter: 'a quarter earlier',
  year: 'a year earlier',
  none: '',
};
const steps: Record<DashboardLeadSet, { label: string; title: string }> = {
  created: { label: 'Added', title: 'Leads added' },
  worked: { label: 'Worked on', title: 'Leads worked on' },
  qualified: { label: 'Qualified', title: 'Qualified leads' },
  converted: { label: 'Converted to a contact', title: 'Converted leads' },
  with_deal: { label: 'Has a deal', title: 'Leads with a deal' },
  won_lead: { label: 'Won a deal', title: 'Leads with a won deal' },
};

export function FunnelWidget() {
  const { context, query, format, openRecords } = useDashboard();
  const leads = useQuery(leadsOptions(context, query));
  return (
    <Widget
      id="funnel"
      title="Lead to won deal"
      info={
        <InfoTip label="How this funnel is counted">
          It follows one group: the leads added in this period. Every step
          counts those same leads as they are now, so recent leads can still
          move down. Deals that did not start as one of these leads are not
          here.
        </InfoTip>
      }
    >
      <WidgetData query={leads} loading="the lead funnel" height={300}>
        {({ funnel, disqualified }) => {
          const first = funnel[0]?.count ?? 0;
          if (!first) return <Empty>No leads were added in this period.</Empty>;
          const last = funnel.at(-1)!;
          return (
            <>
              <p className="dash-lead">
                {percentText((last.count / first) * 100, format.locale)} of{' '}
                {plural(format.locale, first, 'lead')}{' '}
                {last.step === 'won_lead'
                  ? 'led to a won deal so far.'
                  : 'converted so far.'}
              </p>
              <BarList
                label="Lead funnel"
                items={funnel.map(({ step, count, previous }, index) => {
                  const before = funnel[index - 1];
                  return {
                    key: step,
                    label: steps[step].label,
                    share: count / first,
                    value: format.number(count),
                    detail: [
                      ...(before
                        ? [
                            before.count
                              ? `${percentText((count / before.count) * 100, format.locale)} of the step above`
                              : 'Nothing in the step above',
                          ]
                        : []),
                      ...(previous === null
                        ? []
                        : [
                            `${format.number(previous)} ${earlier[query.compare]}`,
                          ]),
                    ].join(' · '),
                  };
                })}
                onSelect={(step) =>
                  openRecords({
                    set: step as DashboardLeadSet,
                    title: steps[step as DashboardLeadSet].title,
                  })
                }
              />
              {disqualified > 0 && (
                <p className="dash-note">
                  {plural(
                    format.locale,
                    disqualified,
                    'lead was',
                    'leads were',
                  )}{' '}
                  disqualified.
                </p>
              )}
            </>
          );
        }}
      </WidgetData>
    </Widget>
  );
}

export function SourcesWidget() {
  const { context, query, format, openRecords } = useDashboard();
  const leads = useQuery(leadsOptions(context, query));
  return (
    <Widget
      id="sources"
      title="Lead sources"
      info={
        <InfoTip label="How lead sources are counted">
          Leads added in this period, grouped by the source on the lead. Won
          value is from deals with the contact each lead became, in the selected
          currency. No cost is recorded, so there is no return on spend.
        </InfoTip>
      }
    >
      <WidgetData query={leads} loading="lead sources" height={300}>
        {({ sources, otherLeads, currency }) => {
          if (!sources.length)
            return <Empty>No leads were added in this period.</Empty>;
          const amount = amountFormat(format.locale, currency);
          const top = sources[0]!.leads;
          const won = sources.some((source) => source.wonAmount !== null);
          const share = (part: number, whole: number) =>
            percentText((part / whole) * 100, format.locale);
          return (
            <>
              <TableContainer
                flush
                label="Lead sources"
                className="dash-table dash-sources"
              >
                <Table>
                  <TableCaption>Lead sources</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Source</TableHead>
                      <TableHead align="end">Leads</TableHead>
                      <TableHead align="end">Qualified</TableHead>
                      <TableHead align="end">Converted</TableHead>
                      {won && <TableHead align="end">Won value</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sources.map((source) => {
                      const name = source.source || 'No source recorded';
                      return (
                        <TableRow key={source.source}>
                          <TableHead scope="row">
                            <button
                              type="button"
                              className="dash-link"
                              onClick={() =>
                                openRecords({
                                  set: 'created',
                                  source: source.source,
                                  title: `Leads from ${source.source ? name : 'no recorded source'}`,
                                })
                              }
                            >
                              {name}
                            </button>
                            <span className="ui-bar-track" aria-hidden="true">
                              <span
                                style={{
                                  width: `${(source.leads / top) * 100}%`,
                                }}
                              />
                            </span>
                          </TableHead>
                          <TableCell align="end">
                            {format.number(source.leads)}
                          </TableCell>
                          <TableCell align="end">
                            {share(source.qualified, source.leads)}
                          </TableCell>
                          <TableCell align="end">
                            {share(source.converted, source.leads)}
                          </TableCell>
                          {won && (
                            <TableCell align="end">
                              {source.won
                                ? amount.short(source.wonAmount ?? 0)
                                : '—'}
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
              {otherLeads > 0 && (
                <p className="dash-note">
                  {plural(format.locale, otherLeads, 'more lead')} came from
                  smaller sources.
                </p>
              )}
            </>
          );
        }}
      </WidgetData>
    </Widget>
  );
}
