import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { InfoTip, Skeleton, Sparkline } from '@crm/ui';
import { DASHBOARD_COMPARISON_LABELS } from '@crm/contracts';
import { summaryOptions } from './dashboard-api';
import { amountFormat, type Change } from './dashboard-format';
import { kpis } from './dashboard-kpis';
import { useDashboard } from './use-dashboard';
import { WidgetData } from './widget';

const recordTitles = {
  won: 'Won deals',
  lost: 'Lost deals',
  open: 'Open deals',
  created: 'New leads',
  converted: 'Converted leads',
} as const;

export function KpiStrip() {
  const { context, query, format, kpis: shown, openRecords } = useDashboard();
  const summary = useQuery(summaryOptions(context, query));
  return (
    <section className="dash-widget dash-kpis" aria-label="Key numbers">
      {summary.isPending ? (
        <div role="status" aria-label="Loading key numbers">
          <ul data-count={shown.length}>
            {shown.map((id) => (
              <li key={id}>
                <Skeleton style={{ width: '55%' }} />
                <Skeleton style={{ width: '80%', height: 28 }} />
                <Skeleton style={{ width: '65%' }} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <WidgetData query={summary} loading="key numbers" height={96}>
          {(data) => {
            const formats = {
              amount: amountFormat(format.locale, data.currency),
              locale: format.locale,
            };
            // A number this role cannot read is left out, never zero.
            const readings = shown.flatMap((id) => {
              const reading = kpis[id].read(data, formats);
              return reading ? [{ id, reading }] : [];
            });
            return (
              <ul data-count={readings.length}>
                {readings.map(({ id, reading }) => {
                  const { label, definition, better } = kpis[id];
                  const { records, values, exact, value } = reading;
                  return (
                    <li key={id}>
                      <div className="dash-kpi-label">
                        <h2>{label}</h2>
                        <InfoTip label={`About ${label.toLowerCase()}`}>
                          {definition}
                        </InfoTip>
                      </div>
                      <div className="dash-kpi-value">
                        {records ? (
                          <button
                            type="button"
                            title={exact}
                            onClick={() =>
                              openRecords({
                                set: records,
                                title:
                                  recordTitles[
                                    records as keyof typeof recordTitles
                                  ],
                              })
                            }
                          >
                            {value}
                            <span className="sr-only">
                              {exact && ` (${exact})`}. Open the records
                            </span>
                          </button>
                        ) : (
                          <span title={exact}>{value}</span>
                        )}
                      </div>
                      {(reading.change || values?.some(Boolean)) && (
                        <div className="dash-kpi-change">
                          {reading.change && (
                            <ChangeText
                              change={reading.change}
                              better={better}
                            />
                          )}
                          {values?.some(Boolean) && (
                            <Sparkline values={values} />
                          )}
                        </div>
                      )}
                      <p>{reading.detail}</p>
                    </li>
                  );
                })}
              </ul>
            );
          }}
        </WidgetData>
      )}
      {summary.data?.comparison && (
        <p className="sr-only">
          Changes compare with:{' '}
          {DASHBOARD_COMPARISON_LABELS[query.compare].toLowerCase()}.
        </p>
      )}
    </section>
  );
}

export function ChangeText({
  change: { direction, text },
  better,
}: {
  change: Change;
  better: 'up' | 'down' | undefined;
}) {
  const Icon = direction === 'up' ? ArrowUp : ArrowDown;
  return (
    <span
      className="dash-change"
      data-tone={
        direction === 'flat' || !better
          ? 'flat'
          : direction === better
            ? 'good'
            : 'bad'
      }
    >
      {direction !== 'flat' && (
        <>
          <Icon size={13} aria-hidden="true" />
          <span className="sr-only">{direction === 'up' ? 'Up' : 'Down'} </span>
        </>
      )}
      {text}
    </span>
  );
}
