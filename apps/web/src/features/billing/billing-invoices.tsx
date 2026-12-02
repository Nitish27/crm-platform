import { useQuery } from '@tanstack/react-query';
import { Button, StatusMessage } from '@crm/ui';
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
          <div
            className="collaboration-table-scroll"
            role="region"
            aria-label="Invoices table"
            tabIndex={0}
          >
            <table className="collaboration-table billing-invoices">
              <thead>
                <tr>
                  <th scope="col">Invoice</th>
                  <th scope="col">Date</th>
                  <th scope="col">Status</th>
                  <th scope="col">Total</th>
                  <th scope="col">Paid</th>
                </tr>
              </thead>
              <tbody>
                {query.data.invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <th scope="row">{invoice.number ?? 'Pending number'}</th>
                    <td>{format.date(invoice.createdAt)}</td>
                    <td>{paymentStatuses[invoice.status]}</td>
                    <td>{money(invoice.total, invoice.currency)}</td>
                    <td>{money(invoice.paid, invoice.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No invoices yet.</p>
        ))}
    </section>
  );
}
