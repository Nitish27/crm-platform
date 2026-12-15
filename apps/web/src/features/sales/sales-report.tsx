import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { DEAL_STAGE_LABELS, type SalesReport } from '@crm/contracts';
import {
  Button,
  SelectField,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@crm/ui';

function formatMoney(currency: SalesReport['currency']) {
  const format = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
  });
  return (value: string) => format.format(value as `${number}`);
}

function monthLabel(month: string) {
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(month + '-01T00:00:00.000Z'));
}

export function SalesMetrics({
  report,
  editTarget,
}: {
  report: SalesReport;
  editTarget?: (() => void) | undefined;
}) {
  const money = formatMoney(report.currency);
  const numbers = new Intl.NumberFormat();
  const attainment = report.target
    ? (Number(report.wonAmount) / Number(report.target.amount)) * 100
    : 0;
  return (
    <section className="sales-overview" aria-labelledby="sales-overview-title">
      <div className="sales-section-heading">
        <h2 id="sales-overview-title">
          {monthLabel(report.month)} · {report.currency}
        </h2>
        <span>UTC calendar month</span>
      </div>
      <dl className="sales-metrics">
        <div>
          <dt>Won value</dt>
          <dd>{money(report.wonAmount)}</dd>
          <dd>{numbers.format(report.wonCount)} won deals</dd>
        </div>
        <div>
          <dt>Weighted forecast</dt>
          <dd>{money(report.forecastAmount)}</dd>
          <dd>From {money(report.openAmount)} in open deals due this month</dd>
        </div>
        <div>
          <dt>Win rate</dt>
          <dd>
            {report.winRate === null
              ? '—'
              : new Intl.NumberFormat(undefined, {
                  style: 'percent',
                  maximumFractionDigits: 1,
                }).format(report.winRate / 100)}
          </dd>
          <dd>
            {numbers.format(report.wonCount)} won ·{' '}
            {numbers.format(report.lostCount)} lost
          </dd>
        </div>
      </dl>
      <div className="sales-target">
        <div>
          <h3>Monthly sales target</h3>
          <p>
            {report.target
              ? `${money(report.wonAmount)} of ${money(report.target.amount)}`
              : 'No target set for this month and currency.'}
          </p>
        </div>
        {editTarget && (
          <Button
            id="sales-edit-target"
            variant="secondary"
            onClick={editTarget}
          >
            {report.target ? 'Edit target' : 'Set target'}
          </Button>
        )}
        {report.target && (
          <div className="sales-attainment">
            <progress
              max={100}
              value={Math.min(attainment, 100)}
              aria-label="Progress toward the monthly sales target"
            />
            <span>
              {new Intl.NumberFormat(undefined, {
                style: 'percent',
                maximumFractionDigits: 1,
              }).format(attainment / 100)}{' '}
              achieved
            </span>
          </div>
        )}
      </div>
      {(report.undatedClosedCount > 0 ||
        report.undatedOpenCount > 0 ||
        report.wonWithoutAmount > 0 ||
        report.openWithoutAmount > 0) && (
        <ul className="sales-notes">
          {report.undatedClosedCount > 0 && (
            <li>
              Closed deals without a recorded close date excluded from monthly
              results ({numbers.format(report.undatedClosedCount)}).
            </li>
          )}
          {report.undatedOpenCount > 0 && (
            <li>
              Open deals without an expected close date excluded from the
              forecast ({numbers.format(report.undatedOpenCount)}).
            </li>
          )}
          {report.wonWithoutAmount > 0 && (
            <li>
              Won deals with no amount recorded this month (
              {numbers.format(report.wonWithoutAmount)}).
            </li>
          )}
          {report.openWithoutAmount > 0 && (
            <li>
              Open deals due this month with no amount recorded (
              {numbers.format(report.openWithoutAmount)}).
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

export function StageReport({ report }: { report: SalesReport }) {
  const [pipelineId, setPipelineId] = useState('');
  const pipelines = new Map(
    report.stages.map((stage) => [stage.pipelineId, stage.pipelineName]),
  );
  const selected = pipelines.has(pipelineId) ? pipelineId : '';
  const money = formatMoney(report.currency);
  const stages = report.stages.filter(
    (stage) => !selected || stage.pipelineId === selected,
  );
  const active = stages.some((stage) => stage.count > 0);
  return (
    <section className="sales-stage-report" aria-labelledby="sales-stage-title">
      <div className="sales-section-heading">
        <div>
          <h2 id="sales-stage-title">Pipeline report</h2>
          <p>
            Open deals due this month and deals won or lost this month, grouped
            by their current stage.
          </p>
        </div>
        {pipelines.size > 1 && (
          <SelectField
            label="Pipeline"
            className="sales-field"
            id="sales-pipeline"
            value={selected}
            onChange={(event) => setPipelineId(event.currentTarget.value)}
          >
            <option value="">All pipelines</option>
            {[...pipelines].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
        )}
      </div>
      {active ? (
        <TableContainer
          label="Sales by pipeline stage"
          className="sales-table-scroll"
        >
          <Table className="crm-table">
            <TableHeader>
              <TableRow>
                <TableHead>Stage</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Deals</TableHead>
                <TableHead>Value</TableHead>
                <TableHead>Probability</TableHead>
                <TableHead>Forecast</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stages.map((stage) => (
                <TableRow key={stage.id}>
                  <TableHead scope="row">
                    {stage.stageName}
                    <Link to="/deals" search={{ pipelineId: stage.pipelineId }}>
                      {stage.pipelineName}
                    </Link>
                  </TableHead>
                  <TableCell>{DEAL_STAGE_LABELS[stage.kind]}</TableCell>
                  <TableCell>{stage.count.toLocaleString()}</TableCell>
                  <TableCell>{money(stage.amount)}</TableCell>
                  <TableCell>{stage.probability}%</TableCell>
                  <TableCell>
                    {stage.forecastAmount === null
                      ? '—'
                      : money(stage.forecastAmount)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <p className="sales-no-deals">
          No deals match this period and currency.
        </p>
      )}
    </section>
  );
}
