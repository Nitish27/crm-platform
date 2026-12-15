import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { InfoTip, Segmented, TimeChart, type TimeSeries } from '@crm/ui';
import { DASHBOARD_COMPARISON_LABELS } from '@crm/contracts';
import { summaryOptions } from './dashboard-api';
import { amountFormat, periodText } from './dashboard-format';
import { summaryPeriod } from './period-summary';
import {
  bucketDeals,
  defaultGrouping,
  groupings,
  type Grouping,
} from './time-buckets';
import { useDashboard } from './use-dashboard';
import { Empty, Widget, WidgetData } from './widget';

const groupingLabels: Record<Grouping, string> = {
  day: 'Daily',
  week: 'Weekly',
  month: 'Monthly',
};

export function RevenueWidget() {
  const { context, view, query, format, today, openRecords } = useDashboard();
  const summary = useQuery(summaryOptions(context, query));
  const [mode, setMode] = useState<'total' | 'each'>('total');
  const [chosen, setChosen] = useState<Grouping>();
  const days = summary.data?.deals?.days.length ?? 0;
  const available = groupings(days);
  const grouping =
    chosen && available.includes(chosen) ? chosen : defaultGrouping(days);
  return (
    <Widget
      id="revenue"
      title="Won deals"
      info={
        <InfoTip label="How won deals are counted">
          The value of deals by the day they were won, in workspace time. A
          monthly target is spread evenly over its days. This is not accounting
          revenue.
        </InfoTip>
      }
      actions={
        <>
          {available.length > 1 && (
            <Segmented
              label="Group by"
              value={grouping}
              options={available.map((value) => ({
                value,
                label: groupingLabels[value],
              }))}
              onValueChange={setChosen}
            />
          )}
          <Segmented
            label="Show"
            value={mode}
            options={[
              { value: 'total', label: 'Running total' },
              { value: 'each', label: 'Each period' },
            ]}
            onValueChange={setMode}
          />
        </>
      }
    >
      <WidgetData query={summary} loading="won deals" height={320}>
        {({ deals, currency, comparison }) => {
          if (!deals) return <Empty>Your role cannot read sales.</Empty>;
          const amount = amountFormat(format.locale, currency);
          const buckets = bucketDeals(deals, grouping, mode === 'total', today);
          const short = (day: string) =>
            format.day(
              day,
              grouping === 'month'
                ? { month: 'short' }
                : { month: 'short', day: 'numeric' },
            );
          const range = (from: string, to: string) =>
            from === to
              ? format.day(from, { dateStyle: 'medium' })
              : periodText({ from, to }, format.locale);
          const kind = mode === 'total' ? 'line' : 'bar';
          const series: TimeSeries[] = [
            ...(comparison
              ? [
                  {
                    key: 'previous',
                    label: DASHBOARD_COMPARISON_LABELS[query.compare],
                    tone: 'compare' as const,
                    kind: kind as 'line' | 'bar',
                    values: buckets.map(({ previous }) => previous),
                    details: buckets.map(({ previousFrom, previousTo }) =>
                      previousFrom && previousTo
                        ? range(
                            mode === 'total'
                              ? deals.previousDays[0]!.date
                              : previousFrom,
                            previousTo,
                          )
                        : undefined,
                    ),
                  },
                ]
              : []),
            {
              key: 'won',
              label: 'This period',
              tone: 'current',
              kind,
              values: buckets.map(({ amount }) => amount),
            },
            ...(deals.target.status === 'set'
              ? [
                  {
                    key: 'target',
                    label: 'Target',
                    tone: 'target' as const,
                    kind: 'line' as const,
                    values: buckets.map(({ target }) => target),
                  },
                ]
              : []),
          ];
          const open = (from: string, to: string) =>
            openRecords({
              set: 'won',
              title: 'Won deals',
              from,
              to,
              description: range(from, to),
            });
          return (
            <>
              <p className="dash-lead">
                {summaryPeriod(deals, amount, format.locale)}
              </p>
              {deals.current.wonCount || Number(deals.previous?.wonAmount) ? (
                <TimeChart
                  label={`Won value, ${mode === 'total' ? 'running total' : groupingLabels[grouping].toLowerCase()}`}
                  points={buckets.map(({ from, to }) => ({
                    key: from,
                    label: short(from),
                    detail: range(
                      mode === 'total' ? deals.days[0]!.date : from,
                      to,
                    ),
                  }))}
                  series={series}
                  format={amount.full}
                  formatAxis={amount.axis}
                  height={296}
                  selectLabel={
                    mode === 'total'
                      ? 'Select to see these deals'
                      : 'Select to see the deals won here'
                  }
                  onSelect={(index) => {
                    const bucket = buckets[index];
                    if (bucket)
                      open(
                        mode === 'total' ? deals.days[0]!.date : bucket.from,
                        bucket.to,
                      );
                  }}
                />
              ) : (
                <Empty>
                  No deals were won in this period
                  {comparison && ' or the one it is compared with'}.
                </Empty>
              )}
              {deals.target.status === 'missing' &&
                context.access.permissions.includes('sales.targets.manage') && (
                  <p className="dash-note">
                    Some months here have no target.{' '}
                    <Link to="/sales">Set targets in Sales</Link>
                  </p>
                )}
              {deals.target.status === 'filtered' && (
                <p className="dash-note">
                  Targets cover the whole workspace, so there is none for{' '}
                  {view === 'mine'
                    ? 'one person'
                    : 'one person, team or pipeline'}
                  .
                </p>
              )}
            </>
          );
        }}
      </WidgetData>
    </Widget>
  );
}
