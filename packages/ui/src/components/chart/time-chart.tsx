import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ChartNoAxesColumn, Table2 } from 'lucide-react';
import { Button } from '../button';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '../table';
import { labelled, ticks } from './scale';
import { useWidth } from './use-width';

export type ChartTone = 'current' | 'compare' | 'target';
export type TimeSeries = {
  key: string;
  label: string;
  tone: ChartTone;
  /** A target is always a dashed line. */
  kind: 'bar' | 'line';
  /** One value for each point. Null leaves a gap, zero does not. */
  values: (number | null)[];
  /** The calendar days behind each value, when they differ from the point. */
  details?: (string | undefined)[];
};
export type TimePoint = { key: string; label: string; detail?: string };

/** Reading order in the legend, the tooltip and the table. */
const order: ChartTone[] = ['current', 'compare', 'target'];
const margin = { top: 10, right: 4, bottom: 24, left: 52 };

/**
 * Values over time on one axis. Pointer and arrow keys read each point, and
 * the same numbers are available as a table.
 */
export function TimeChart({
  label,
  points,
  series,
  format,
  formatAxis = format,
  height = 240,
  onSelect,
  selectLabel,
}: {
  label: string;
  points: TimePoint[];
  series: TimeSeries[];
  format: (value: number) => string;
  formatAxis?: (value: number) => string;
  height?: number;
  /** Opens the records behind one point. */
  onSelect?: (index: number) => void;
  selectLabel?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hidden, setHidden] = useState<string[]>([]);
  const [active, setActive] = useState<number>();
  const [table, setTable] = useState(false);
  const hint = useId();
  const visible = series.filter(({ key }) => !hidden.includes(key));
  const listed = [...series].sort(
    (a, b) => order.indexOf(a.tone) - order.indexOf(b.tone),
  );
  const read = listed.filter(({ key }) => !hidden.includes(key));
  const scale = ticks(
    Math.max(0, ...visible.flatMap(({ values }) => values.map((v) => v ?? 0))),
  );
  const top = scale.at(-1)!;
  const plot = {
    width: Math.max(width - margin.left - margin.right, 40),
    height: height - margin.top - margin.bottom,
  };
  const band = plot.width / Math.max(points.length, 1);
  const x = (index: number) => margin.left + band * (index + 0.5);
  const y = (value: number) =>
    margin.top + plot.height * (1 - Math.min(value / top, 1));
  const bars = visible.filter(({ kind }) => kind === 'bar');
  const lines = visible.filter(({ kind }) => kind === 'line');
  const barWidth = Math.max(
    1.5,
    Math.min(24, (band * 0.72) / Math.max(bars.length, 1) - 2),
  );
  const current = active === undefined ? undefined : points[active];
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const left = event.currentTarget.getBoundingClientRect().left;
    const index = Math.floor((event.clientX - left - margin.left) / band);
    setActive(Math.min(Math.max(index, 0), points.length - 1));
  };
  const keyboard = (event: KeyboardEvent) => {
    const last = points.length - 1;
    const next = {
      ArrowLeft: Math.max((active ?? points.length) - 1, 0),
      ArrowRight: Math.min((active ?? -1) + 1, last),
      Home: 0,
      End: last,
    }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      setActive(next);
    } else if (event.key === 'Escape' && active !== undefined) {
      event.stopPropagation();
      setActive(undefined);
    } else if (event.key === 'Enter' && active !== undefined && onSelect) {
      event.preventDefault();
      onSelect(active);
    }
  };
  const reading = (index: number) =>
    read.flatMap(({ key, label: name, tone, values, details }) => {
      const value = values[index];
      return value === null || value === undefined
        ? []
        : [{ key, name, tone, text: format(value), detail: details?.[index] }];
    });

  return (
    <div className="ui-chart">
      <div className="ui-chart-bar">
        <div className="ui-chart-legend" role="group" aria-label="Series">
          {listed.map(({ key, label: name, tone, kind }) => {
            const shown = !hidden.includes(key);
            return (
              <button
                key={key}
                type="button"
                className="ui-chart-key"
                aria-pressed={shown}
                disabled={shown && visible.length === 1}
                onClick={() =>
                  setHidden((keys) =>
                    shown
                      ? [...keys, key]
                      : keys.filter((item) => item !== key),
                  )
                }
              >
                <span
                  className="ui-chart-swatch"
                  data-tone={tone}
                  data-kind={kind}
                  aria-hidden="true"
                />
                {name}
              </button>
            );
          })}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="ui-chart-view"
          onClick={() => setTable((shown) => !shown)}
        >
          {table ? (
            <ChartNoAxesColumn size={15} aria-hidden="true" />
          ) : (
            <Table2 size={15} aria-hidden="true" />
          )}
          {table ? 'Chart' : 'Table'}
          <span className="sr-only"> view of {label}</span>
        </Button>
      </div>
      {table ? (
        <TableContainer
          label={label}
          className="ui-chart-table"
          style={{ height }}
        >
          <Table>
            <TableCaption>{label}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead>
                {read.map(({ key, label: name }) => (
                  <TableHead key={key} align="end">
                    {name}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {points.map((point, index) => (
                <TableRow key={point.key}>
                  <TableHead scope="row">
                    {point.detail ?? point.label}
                  </TableHead>
                  {read.map(({ key, values }) => (
                    <TableCell key={key} align="end">
                      {values[index] === null || values[index] === undefined
                        ? '—'
                        : format(values[index])}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <div
          ref={ref}
          className="ui-chart-plot"
          style={{ height }}
          role="group"
          aria-roledescription="chart"
          aria-label={label}
          aria-describedby={hint}
          tabIndex={0}
          data-selectable={Boolean(onSelect)}
          onPointerMove={move}
          onPointerLeave={() => setActive(undefined)}
          onBlur={() => setActive(undefined)}
          onKeyDown={keyboard}
          onClick={() => active !== undefined && onSelect?.(active)}
        >
          <svg width={width} height={height} aria-hidden="true">
            {scale.map((value) => (
              <g key={value}>
                <line
                  className="ui-chart-grid"
                  x1={margin.left}
                  x2={width - margin.right}
                  y1={y(value)}
                  y2={y(value)}
                />
                <text
                  className="ui-chart-text"
                  x={margin.left - 10}
                  y={y(value)}
                  dy="0.32em"
                  textAnchor="end"
                >
                  {formatAxis(value)}
                </text>
              </g>
            ))}
            {labelled(points.length, plot.width, 60).map((index) => (
              <text
                key={points[index]!.key}
                className="ui-chart-text"
                x={x(index)}
                y={height - 6}
                textAnchor={
                  index === points.length - 1 && band < 60 ? 'end' : 'middle'
                }
                dx={index === points.length - 1 && band < 60 ? band / 2 : 0}
              >
                {points[index]!.label}
              </text>
            ))}
            {active !== undefined &&
              (bars.length ? (
                <rect
                  className="ui-chart-band"
                  x={margin.left + band * active}
                  y={margin.top}
                  width={band}
                  height={plot.height}
                />
              ) : (
                <line
                  className="ui-chart-cross"
                  x1={x(active)}
                  x2={x(active)}
                  y1={margin.top}
                  y2={margin.top + plot.height}
                />
              ))}
            {bars.map(({ key, tone, values }, place) =>
              values.map((value, index) => {
                if (!value) return null;
                const group = bars.length * (barWidth + 2) - 2;
                const left = x(index) - group / 2 + place * (barWidth + 2);
                const tall = Math.max(margin.top + plot.height - y(value), 1);
                const round = Math.min(4, barWidth / 2, tall);
                return (
                  <path
                    key={key + points[index]!.key}
                    className="ui-chart-fill"
                    data-tone={tone}
                    d={`M${left},${y(0)}v${round - tall}q0,${-round} ${round},${-round}h${barWidth - 2 * round}q${round},0 ${round},${round}v${tall - round}z`}
                  />
                );
              }),
            )}
            {lines.map(({ key, tone, values }) => (
              <path
                key={key}
                className="ui-chart-line"
                data-tone={tone}
                d={linePath(values, x, y, band)}
              />
            ))}
            {active !== undefined &&
              lines.map(({ key, tone, values }) => {
                const value = values[active];
                return value === null || value === undefined ? null : (
                  <circle
                    key={key}
                    className="ui-chart-dot"
                    data-tone={tone}
                    cx={x(active)}
                    cy={y(value)}
                    r={4.5}
                  />
                );
              })}
          </svg>
          {current && active !== undefined && (
            <div
              className="ui-chart-tip"
              aria-hidden="true"
              style={{
                left: x(active),
                transform: `translateX(${x(active) > width / 2 ? 'calc(-100% - 12px)' : '12px'})`,
              }}
            >
              <p>{current.detail ?? current.label}</p>
              <dl>
                {reading(active).map(({ key, name, tone, text, detail }) => (
                  <div key={key}>
                    <dt>
                      <span
                        className="ui-chart-swatch"
                        data-tone={tone}
                        data-kind="line"
                      />
                      {name}
                      {detail && <small>{detail}</small>}
                    </dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
              {onSelect && selectLabel && <small>{selectLabel}</small>}
            </div>
          )}
          <p id={hint} className="sr-only">
            Use the left and right arrow keys to read each point.
            {onSelect && ' Press Enter to open its records.'}
          </p>
          <p className="sr-only" aria-live="polite">
            {current &&
              active !== undefined &&
              `${current.detail ?? current.label}: ${reading(active)
                .map(({ name, text }) => `${name} ${text}`)
                .join(', ')}`}
          </p>
        </div>
      )}
    </div>
  );
}

/** Straight segments between points, broken where there is no value. */
function linePath(
  values: (number | null)[],
  x: (index: number) => number,
  y: (value: number) => number,
  band: number,
) {
  let open = false;
  const path = values.map((value, index) => {
    if (value === null) {
      open = false;
      return '';
    }
    const command = `${open ? 'L' : 'M'}${x(index)},${y(value)}`;
    open = true;
    return command;
  });
  // A single point has no length, so it becomes a short level line.
  if (values.length === 1 && values[0] !== null)
    return `M${x(0) - band / 4},${y(values[0]!)}h${band / 2}`;
  return path.join('');
}
