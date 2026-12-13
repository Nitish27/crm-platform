import { useQuery } from '@tanstack/react-query';
import type { ReportResult, SavedReport } from '@crm/contracts';
import {
  Button,
  StatusMessage,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@crm/ui';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { reportOptions } from './reports-api';

export function ReportTable({
  result,
  limit,
  truncationLimit = 100,
}: {
  result: ReportResult;
  limit?: number;
  truncationLimit?: number;
}) {
  const rows = result.rows.slice(0, limit);
  const maximums = result.metrics.map((_, column) =>
    Math.max(1, ...rows.map((row) => row.values[column] ?? 0)),
  );
  return (
    <>
      <p className="report-note">
        {result.from} through {result.through} · UTC
      </p>
      {rows.length === 0 ? (
        <p>No records match this period.</p>
      ) : (
        <TableContainer label={result.dimension + ' report'}>
          <Table className="report-table">
            <TableHeader>
              <TableRow>
                <TableHead>{result.dimension}</TableHead>
                {result.metrics.map((metric) => (
                  <TableHead key={metric}>{metric}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => (
                <TableRow key={index}>
                  <TableHead scope="row">{row.label}</TableHead>
                  {row.values.map((value, column) => (
                    <TableCell key={column}>
                      <span className="report-value">
                        {value.toLocaleString()}
                      </span>
                      <span className="report-bar" aria-hidden="true">
                        <span
                          style={{
                            width: `${(value / maximums[column]!) * 100}%`,
                          }}
                        />
                      </span>
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {result.truncated && (
        <p className="report-note">
          The report shows up to {truncationLimit} rows.
        </p>
      )}
      {rows.length < result.rows.length && (
        <p className="report-note">
          Showing {rows.length} of {result.rows.length} rows.
        </p>
      )}
    </>
  );
}

export function DashboardReport({
  context,
  report,
  open,
}: {
  context: CollaborationContext;
  report: SavedReport;
  open: () => void;
}) {
  const query = useQuery(reportOptions(context, report.id));
  return (
    <article className="report-panel">
      <div className="report-between">
        <h3>{report.name}</h3>
        <Button variant="secondary" onClick={open}>
          Open report
        </Button>
      </div>
      {query.isPending && <p role="status">Loading report…</p>}
      {query.isError && (
        <StatusMessage title="Unable to load report" tone="error">
          {query.error.message}
        </StatusMessage>
      )}
      {query.isSuccess && <ReportTable result={query.data} limit={6} />}
    </article>
  );
}
