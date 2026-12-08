import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  DEAL_CURRENCIES,
  salesReportQuerySchema,
  type SalesReportQuery,
  type SalesTarget,
} from '@crm/contracts';
import { Button, Input, Label, StatusMessage } from '@crm/ui';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { salesReportOptions } from './sales-api';
import { SalesRecommendations } from './sales-recommendations';
import { SalesMetrics, StageReport } from './sales-report';
import { TargetEditor } from './target-editor';
import './sales.css';

export function SalesPage() {
  return (
    <CollaborationAccess permission="sales.read">
      {(context) =>
        context.access.permissions.includes('deals.read') &&
        context.access.permissions.includes('pipelines.read') ? (
          <SalesDashboard context={context} />
        ) : (
          <StatusMessage title="Deal and pipeline access required">
            Ask a workspace owner for access to both.
          </StatusMessage>
        )
      }
    </CollaborationAccess>
  );
}

function SalesDashboard({ context }: { context: CollaborationContext }) {
  const [period, setPeriod] = useState<SalesReportQuery>(() => ({
    month: new Date().toISOString().slice(0, 7),
    currency: 'USD',
  }));
  const [filterError, setFilterError] = useState('');
  const [editor, setEditor] = useState<{
    target: SalesTarget | null;
    period: SalesReportQuery;
  } | null>(null);
  const report = useQuery(salesReportOptions(context, period));
  const canEdit = context.access.permissions.includes('sales.targets.manage');
  return (
    <div className="collaboration-page sales-page">
      <PageHeader
        title="Sales"
        description={`Revenue, forecasts, and targets for ${context.organizationName}.`}
        actions={
          <Button variant="secondary" asChild>
            <Link to="/deals">View deals</Link>
          </Button>
        }
      />
      <form
        className="sales-filters"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const query = salesReportQuerySchema.safeParse({
            month: form.get('month'),
            currency: form.get('currency'),
          });
          if (!query.success) {
            setFilterError(
              query.error.issues[0]?.message ?? 'Check the report filters.',
            );
            return;
          }
          setFilterError('');
          setPeriod(query.data);
        }}
      >
        <div className="sales-field">
          <Label htmlFor="sales-month">Report month</Label>
          <Input
            id="sales-month"
            name="month"
            type="month"
            required
            defaultValue={period.month}
            placeholder="YYYY-MM"
            aria-invalid={Boolean(filterError)}
            aria-describedby={filterError ? 'sales-filter-error' : undefined}
          />
        </div>
        <div className="sales-field">
          <Label htmlFor="sales-currency">Currency</Label>
          <select
            id="sales-currency"
            name="currency"
            className="ui-input"
            defaultValue={period.currency}
          >
            {DEAL_CURRENCIES.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit">Apply filters</Button>
      </form>
      {filterError && (
        <p role="alert" id="sales-filter-error">
          {filterError}
        </p>
      )}
      {report.isPending && <PageSkeleton />}
      {report.isError && (
        <StatusMessage
          tone="error"
          title="Unable to load the sales report"
          action={
            <Button onClick={() => void report.refetch()}>Try again</Button>
          }
        >
          {report.error.message}
        </StatusMessage>
      )}
      {report.isSuccess && (
        <>
          <SalesMetrics
            report={report.data}
            editTarget={
              canEdit
                ? () => setEditor({ target: report.data.target, period })
                : undefined
            }
          />
          <SalesRecommendations
            key={period.month + ':' + period.currency}
            context={context}
            period={period}
          />
          <StageReport report={report.data} />
        </>
      )}
      {editor && (
        <TargetEditor
          context={context}
          target={editor.target}
          period={editor.period}
          close={() => setEditor(null)}
        />
      )}
    </div>
  );
}
