import { useQuery } from '@tanstack/react-query';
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
import { useRegionalFormat } from '../settings/use-regional-format';
import { invoiceOptions } from './billing-api';

const zeroDecimal = new Set([
  'bif',
  'clp',
  'djf',
  'gnf',
  'jpy',
  'kmf',
  'krw',
  'mga',
  'pyg',
  'rwf',
  'vnd',
  'vuv',
  'xaf',
  'xof',
  'xpf',
]);
const threeDecimal = new Set(['bhd', 'jod', 'kwd', 'omr', 'tnd']);
const paymentStatuses = {
  draft: 'Draft',
  open: 'Open',
  paid: 'Paid',
  uncollectible: 'Uncollectible',
  void: 'Void',
};
function money(amount: number, currency: string) {
  const scale = zeroDecimal.has(currency)
    ? 1
    : threeDecimal.has(currency)
      ? 1000
      : 100;
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
  }).format(amount / scale);
}

export function BillingInvoices({
  context,
}: {
  context: CollaborationContext;
}) {
  const query = useQuery(invoiceOptions(context));
  const format = useRegionalFormat();
  return (
    <section className="billing-panel" aria-labelledby="billing-invoices">
      <h2 id="billing-invoices">Recent invoices</h2>
      {query.isPending && <p role="status">Loading invoices…</p>}
      {query.isError && (
        <StatusMessage
          title="Unable to load invoices"
          tone="error"
          action={
            <Button variant="secondary" onClick={() => void query.refetch()}>
              Try again
            </Button>
          }
        >
          {query.error.message}
        </StatusMessage>
      )}
      {query.isSuccess &&
        (query.data.invoices.length ? (
          <TableContainer label="Invoices table">
            <Table className="billing-invoices">
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Paid</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.invoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableHead scope="row">
                      {invoice.number ?? 'Pending number'}
                    </TableHead>
                    <TableCell>{format.date(invoice.createdAt)}</TableCell>
                    <TableCell>{paymentStatuses[invoice.status]}</TableCell>
                    <TableCell>
                      {money(invoice.total, invoice.currency)}
                    </TableCell>
                    <TableCell>
                      {money(invoice.paid, invoice.currency)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : (
          <p>No invoices yet.</p>
        ))}
    </section>
  );
}
