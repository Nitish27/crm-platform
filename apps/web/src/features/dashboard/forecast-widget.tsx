import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button, InfoTip, ProgressBar, Segmented } from '@crm/ui';
import type { DashboardForecast, DashboardHorizon } from '@crm/contracts';
import { forecastOptions } from './dashboard-api';
import { amountFormat, plural } from './dashboard-format';
import { useDashboard } from './use-dashboard';
import { Empty, Widget, WidgetData } from './widget';

export function ForecastWidget() {
  const { context, filters, format } = useDashboard();
  const [horizon, setHorizon] = useState<DashboardHorizon>('month');
  const forecast = useQuery(forecastOptions(context, filters, horizon));
  return (
    <Widget
      id="forecast"
      title="Forecast"
      info={
        <InfoTip label="How the forecast is calculated">
          Expected is what is already won plus each open deal due by the end of
          the {horizon}, times the win chance of its stage. Lowest counts only
          won deals and best counts every due deal in full. Coverage is the open
          value due divided by what is still to win. It is arithmetic, not a
          prediction, and it does not follow the period filter.
        </InfoTip>
      }
      actions={
        <Segmented
          label="Forecast for"
          value={horizon}
          options={[
            { value: 'month', label: 'Month' },
            { value: 'quarter', label: 'Quarter' },
          ]}
          onValueChange={setHorizon}
        />
      }
    >
      <WidgetData query={forecast} loading="the forecast" height={320}>
        {(data) => (
          <ForecastDetails
            data={data}
            amount={amountFormat(format.locale, data.currency)}
          />
        )}
      </WidgetData>
    </Widget>
  );
}

function ForecastDetails({
  data: {
    horizon,
    period,
    currency,
    target,
    won,
    open,
    late,
    undated,
    coverage,
  },
  amount,
}: {
  data: DashboardForecast;
  amount: ReturnType<typeof amountFormat>;
}) {
  const { context, format, openRecords } = useDashboard();
  if (!currency)
    return <Empty>The forecast starts with your first deal.</Empty>;
  const closed = Number(won.amount);
  const weighted = Number(open.weighted);
  const expected = closed + weighted;
  const best = closed + Number(open.amount);
  const goal = target.status === 'set' ? Number(target.amount) : undefined;
  const gap = goal === undefined ? null : expected - goal;
  const name = format.day(
    period.from,
    horizon === 'month' ? { month: 'long' } : { month: 'short' },
  );
  const until =
    horizon === 'month'
      ? name
      : `${name} – ${format.day(period.to, { month: 'short' })}`;
  const due = () =>
    openRecords({
      set: 'forecast',
      horizon,
      title: `Open deals due in ${until}`,
      description: 'Expected to close by the end of the period',
    });
  return (
    <div className="dash-forecast">
      <p className="dash-figure">
        {amount.short(expected)} <span>expected for {until}</span>
      </p>
      {gap !== null && (
        <p className="dash-gap" data-tone={gap < 0 ? 'bad' : 'good'}>
          {gap < 0
            ? `${amount.short(-gap)} short of target`
            : gap
              ? `${amount.short(gap)} above target`
              : 'Exactly on target'}
        </p>
      )}
      <ProgressBar
        label={`${amount.full(closed)} won and ${amount.full(weighted)} weighted${goal === undefined ? '' : `, against a target of ${amount.full(goal)}`}.`}
        parts={[
          { label: 'Won', value: closed, tone: 'current' },
          { label: 'Weighted', value: weighted, tone: 'expected' },
        ]}
        goal={goal}
      />
      <dl>
        <Row
          tone="current"
          label="Won so far"
          value={amount.full(won.amount)}
        />
        <Row
          tone="expected"
          label="Weighted open deals"
          value={amount.full(weighted.toFixed(2))}
        />
        {goal !== undefined && (
          <Row tone="goal" label="Target" value={amount.full(goal)} />
        )}
        <Row
          label="Lowest to best"
          value={`${amount.short(closed)} – ${amount.short(best)}`}
        />
        {coverage !== null && (
          <Row
            label="Pipeline coverage"
            value={`${format.number(Math.round(coverage * 10) / 10)}×`}
          />
        )}
      </dl>
      {goal === undefined && target.status === 'missing' && (
        <p className="dash-note">
          No target is set.{' '}
          {context.access.permissions.includes('sales.targets.manage') && (
            <Link to="/sales">Set one in Sales</Link>
          )}
        </p>
      )}
      {(late.count > 0 || undated > 0) && (
        <p className="dash-note">
          Left out:{' '}
          {[
            ...(late.count
              ? [
                  `${plural(format.locale, late.count, 'deal')} due before ${until}`,
                ]
              : []),
            ...(undated
              ? [
                  `${plural(format.locale, undated, 'deal')} without a close date`,
                ]
              : []),
          ].join(' and ')}
          .
        </p>
      )}
      {open.count > 0 && (
        <Button size="sm" variant="secondary" onClick={due}>
          See {plural(format.locale, open.count, 'deal')} due
        </Button>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'current' | 'expected' | 'goal';
}) {
  return (
    <div>
      <dt>
        {tone && (
          <span className="dash-swatch" data-tone={tone} aria-hidden="true" />
        )}
        {label}
      </dt>
      <dd>{value}</dd>
    </div>
  );
}
