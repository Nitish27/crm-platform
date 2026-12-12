import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button, Skeleton } from '@crm/ui';
import type { SalesReport } from '@crm/contracts';
import { currentData } from '../../app/current-data';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { money } from '../crm/deal-format';
import { salesReportOptions } from '../sales/sales-api';
import { HomeSection } from './home-section';

export function HomeSales({
  context,
  month,
  currency,
}: {
  context: CollaborationContext;
  month: string;
  currency: SalesReport['currency'] | null;
}) {
  const report = useQuery({
    ...salesReportOptions(context, { month, currency: currency ?? 'USD' }),
    enabled: currency !== null,
  });
  const progress = currentData(report);
  const monthName = new Intl.DateTimeFormat(undefined, {
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(month + '-01T00:00:00.000Z'));
  return (
    <HomeSection
      id="home-sales"
      title={`${monthName} sales`}
      link={<Link to="/sales">Open sales</Link>}
    >
      {currency === null ? (
        <p className="home-empty">Sales appear here once you add a deal.</p>
      ) : report.isPending ? (
        <Skeleton className="home-sales-loading" />
      ) : !progress ? (
        <div className="home-empty" role="alert">
          <p>{report.error?.message}</p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void report.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : (
        <SalesProgress
          report={progress}
          canSetTarget={context.access.permissions.includes(
            'sales.targets.manage',
          )}
        />
      )}
    </HomeSection>
  );
}

function SalesProgress({
  report,
  canSetTarget,
}: {
  report: SalesReport;
  canSetTarget: boolean;
}) {
  const show = (amount: number) => money(amount.toFixed(2), report.currency);
  const won = Number(report.wonAmount);
  const forecast = Number(report.forecastAmount);
  const target = report.target ? Number(report.target.amount) : null;
  const share = (amount: number) =>
    target ? Math.min(100, (amount / target) * 100) : 0;
  const wonShare = share(won);
  const forecastShare = Math.min(100 - wonShare, share(forecast));
  const left = target === null ? 0 : target - won - forecast;
  return (
    <>
      <p className="home-sales-total">
        {show(won)}{' '}
        <span>{target === null ? 'won' : `won of ${show(target)} target`}</span>
      </p>
      {target !== null && (
        <div
          className="home-sales-bar"
          role="img"
          aria-label={`Won ${Math.round(wonShare)}% of the target. The forecast adds ${Math.round(forecastShare)}%.`}
        >
          <span style={{ width: `${wonShare}%` }} />
          <span style={{ width: `${forecastShare}%` }} />
        </div>
      )}
      <p>
        {forecast > 0
          ? `Open deals are forecast to add ${show(forecast)}`
          : 'No open deals are due to close this month'}
        {target === null || won >= target
          ? '.'
          : left > 0
            ? `, leaving ${show(left)} to find.`
            : ', enough to reach the target.'}
      </p>
      {target === null && canSetTarget && (
        <Link className="home-more" to="/sales">
          Set a monthly target
        </Link>
      )}
    </>
  );
}
