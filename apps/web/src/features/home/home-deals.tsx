import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Badge, Button } from '@crm/ui';
import type { SalesSignal, Today } from '@crm/contracts';
import { ActivityForm } from '../activities/activity-form';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { DealForm } from '../crm/deal-form';
import { money } from '../crm/deal-format';
import { useRegionalFormat } from '../settings/use-regional-format';
import { HomeSection } from './home-section';
import { signalText } from './home-summary';

type Deals = NonNullable<Today['deals']>;
type Item = Deals['items'][number];

const fixes: Partial<
  Record<SalesSignal, { label: string; form: 'deal' | 'task' }>
> = {
  PAST_CLOSE_DATE: { label: 'Update date', form: 'deal' },
  MISSING_CLOSE_DATE: { label: 'Set date', form: 'deal' },
  MISSING_AMOUNT: { label: 'Set value', form: 'deal' },
  STALE: { label: 'Add task', form: 'task' },
};

export function HomeDeals({
  context,
  deals,
  date,
}: {
  context: CollaborationContext;
  deals: Deals;
  date: string;
}) {
  const format = useRegionalFormat();
  const [open, setOpen] = useState<{ item: Item; form: 'deal' | 'task' }>();
  const { permissions } = context.access;
  const can = {
    deal: permissions.includes('deals.update'),
    task: permissions.includes('activities.write'),
  };
  const shortDate = (value: string) =>
    format.day(value, { month: 'short', day: 'numeric' });
  const close = () => setOpen(undefined);
  const deal = open?.item.deal;
  return (
    <HomeSection
      id="home-deals"
      title="Deals that need attention"
      link={<Link to="/deals">Open board</Link>}
    >
      {deals.items.length ? (
        <ul className="home-deals">
          {deals.items.map((item) => {
            const { deal, signal } = item;
            const fix = fixes[signal];
            return (
              <li key={deal.id}>
                <div className="home-deal-name">
                  <Link to="/deals/$dealId" params={{ dealId: deal.id }}>
                    {deal.name}
                  </Link>
                  <small>{deal.company?.name ?? deal.stage.name}</small>
                </div>
                <Badge
                  tone={
                    signal === 'PAST_CLOSE_DATE' || signal === 'OVERDUE_TASK'
                      ? 'error'
                      : 'warning'
                  }
                >
                  {signalText(signal, deal, date, shortDate)}
                </Badge>
                <span className="home-deal-amount">
                  {deal.amount === null ? (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="sr-only">No value</span>
                    </>
                  ) : (
                    money(deal.amount, deal.currency)
                  )}
                </span>
                {fix && can[fix.form] ? (
                  <Button
                    id={`home-deal-${deal.id}`}
                    size="sm"
                    variant="secondary"
                    aria-label={`${fix.label}, ${deal.name}`}
                    onClick={() => setOpen({ item, form: fix.form })}
                  >
                    {fix.label}
                  </Button>
                ) : (
                  <Button asChild size="sm" variant="secondary">
                    <Link
                      to="/deals/$dealId"
                      params={{ dealId: deal.id }}
                      aria-label={`Open deal, ${deal.name}`}
                    >
                      Open deal
                    </Link>
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="home-empty">
          None of your open deals need attention right now.
        </p>
      )}
      {deals.total > deals.items.length && (
        <p className="home-empty">
          Showing {deals.items.length} of {format.number(deals.total)}. Oldest
          close dates come first.
        </p>
      )}
      {open?.form === 'deal' && deal && (
        <DealForm
          context={context}
          deal={deal}
          pipeline={{ ...deal.pipeline, stages: [deal.stage] }}
          stageId={deal.stage.id}
          returnFocus={`home-deal-${deal.id}`}
          close={close}
        />
      )}
      {open?.form === 'task' && deal && (
        <ActivityForm
          context={context}
          kind="TASK"
          record={{ kind: 'deal', id: deal.id }}
          returnFocus={`home-deal-${deal.id}`}
          close={close}
        />
      )}
    </HomeSection>
  );
}
