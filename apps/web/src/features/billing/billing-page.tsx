import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import {
  WORKSPACE_PLANS,
  type BillingCycle,
  type BillingStatus,
  type BillingView,
} from '@crm/contracts';
import { Button, Label, StatusMessage } from '@crm/ui';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { AuthFeedback } from '../auth/auth-feedback';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { refreshCrm } from '../crm/queries';
import { useRegionalFormat } from '../settings/use-regional-format';
import { SettingsLayout } from '../settings/settings-layout';
import {
  billingOptions,
  openCheckout,
  openPortal,
  refreshBilling,
} from './billing-api';
import { BillingInvoices } from './billing-invoices';
import './billing.css';

const statusLabels: Record<BillingStatus, string> = {
  NONE: 'No subscription',
  ACTIVE: 'Active',
  TRIALING: 'Provider trial',
  PAST_DUE: 'Payment past due',
  UNPAID: 'Unpaid',
  CANCELED: 'Canceled',
  INCOMPLETE: 'Payment pending',
  INCOMPLETE_EXPIRED: 'Payment expired',
  PAUSED: 'Paused',
  UNRECOGNIZED: 'Plan requires review',
};

export function BillingPage() {
  const { checkout } = useSearch({ from: '/settings/billing' });
  return (
    <SettingsLayout>
      <CollaborationAccess permission="billing.read">
        {(context) => (
          <div className="collaboration-page billing-page">
            <PageHeader
              title="Billing"
              description={`Manage the plan, usage, and invoices for ${context.organizationName}.`}
            />
            {checkout === 'returned' && (
              <StatusMessage title="Returned from checkout">
                Billing updates after Stripe confirms your subscription. Use
                Refresh billing to check the latest status.
              </StatusMessage>
            )}
            <BillingContent context={context} />
          </div>
        )}
      </CollaborationAccess>
    </SettingsLayout>
  );
}

function BillingContent({ context }: { context: CollaborationContext }) {
  const query = useQuery(billingOptions(context));
  if (query.isPending) return <PageSkeleton />;
  if (query.isError)
    return (
      <StatusMessage
        title="Unable to load billing"
        tone="error"
        action={<Button onClick={() => void query.refetch()}>Try again</Button>}
      >
        {query.error.message}
      </StatusMessage>
    );
  const billing = query.data;
  return (
    <>
      <BillingPlan context={context} billing={billing} />
      <BillingUsage billing={billing} />
      <PlanComparison />
      {billing.hasCustomer && billing.paymentMode !== 'DISABLED' && (
        <BillingInvoices context={context} />
      )}
    </>
  );
}

function BillingPlan({
  context,
  billing,
}: {
  context: CollaborationContext;
  billing: BillingView;
}) {
  const client = useQueryClient();
  const format = useRegionalFormat();
  const [choice, setChoice] = useState<BillingCycle>('MONTHLY');
  const canManage = context.access.permissions.includes('billing.manage');
  const ready = billing.paymentMode !== 'DISABLED';
  const cycle = billing.pendingCheckout?.cycle ?? choice;
  const action = useMutation({
    mutationFn: (action: 'checkout' | 'portal') =>
      action === 'checkout'
        ? openCheckout(context, cycle)
        : openPortal(context),
    onError: () => refreshCrm(client, context),
  });
  const refresh = useMutation({
    mutationFn: async () => {
      if (ready && canManage && billing.hasCustomer)
        await refreshBilling(context);
    },
    onSuccess: () => refreshCrm(client, context),
  });
  const launch = (intent: 'checkout' | 'portal') =>
    action.mutate(intent, {
      onSuccess: ({ url }) => window.location.assign(url),
    });
  const title =
    billing.source === 'TRIAL'
      ? 'Pro trial'
      : billing.plan === 'PRO'
        ? 'Pro subscription'
        : 'Free plan';
  return (
    <section className="billing-panel" aria-labelledby="billing-plan">
      <h2 id="billing-plan">{title}</h2>
      <dl className="billing-facts">
        {billing.source === 'TRIAL' && (
          <div>
            <dt>Trial ends</dt>
            <dd>{format.date(billing.trialEndsAt)}</dd>
          </div>
        )}
        {billing.status !== 'NONE' && (
          <div>
            <dt>Subscription status</dt>
            <dd>{statusLabels[billing.status]}</dd>
          </div>
        )}
        {billing.cycle && (
          <div>
            <dt>Billing cycle</dt>
            <dd>{billing.cycle === 'ANNUAL' ? 'Annual' : 'Monthly'}</dd>
          </div>
        )}
        {billing.currentPeriodEnd && (
          <div>
            <dt>
              {billing.cancelAtPeriodEnd
                ? 'Access ends'
                : 'Current period ends'}
            </dt>
            <dd>{format.date(billing.currentPeriodEnd)}</dd>
          </div>
        )}
      </dl>
      {!ready && (
        <p className="billing-note">
          Stripe payments are disabled in this environment.
        </p>
      )}
      {billing.paymentMode === 'TEST' && (
        <p className="billing-note">Stripe test mode</p>
      )}
      {canManage && ready && billing.canCheckout && (
        <div className="billing-actions">
          <div className="billing-cycle">
            <Label htmlFor="billing-cycle">Pro billing cycle</Label>
            <select
              className="ui-input"
              id="billing-cycle"
              value={cycle}
              disabled={Boolean(billing.pendingCheckout) || action.isPending}
              onChange={(event) =>
                setChoice(event.currentTarget.value as BillingCycle)
              }
            >
              <option value="MONTHLY">Monthly</option>
              <option value="ANNUAL">Annual</option>
            </select>
          </div>
          <Button
            disabled={action.isPending || refresh.isPending}
            onClick={() => launch('checkout')}
          >
            {billing.pendingCheckout
              ? 'Continue checkout'
              : 'Open Stripe Checkout'}
          </Button>
        </div>
      )}
      {billing.pendingCheckout && canManage && (
        <p className="billing-note">
          Checkout reserved until{' '}
          {format.date(billing.pendingCheckout.expiresAt)}.
        </p>
      )}
      {canManage && ready && billing.canCheckout && (
        <p className="billing-note">
          Review the price and payment terms in Stripe Checkout.
        </p>
      )}
      <div className="billing-actions">
        {canManage && ready && billing.hasCustomer && (
          <Button
            variant="secondary"
            disabled={action.isPending || refresh.isPending}
            onClick={() => launch('portal')}
          >
            Open billing portal
          </Button>
        )}
        <Button
          variant="secondary"
          disabled={action.isPending || refresh.isPending}
          onClick={() => refresh.mutate()}
        >
          {refresh.isPending ? 'Refreshing…' : 'Refresh billing'}
        </Button>
      </div>
      <AuthFeedback error={action.error ?? refresh.error} />
    </section>
  );
}

function BillingUsage({ billing }: { billing: BillingView }) {
  const { usage, limits } = billing;
  const entries = [
    {
      name: 'Seats',
      used: usage.members + usage.pendingInvitations,
      limit: limits.seats,
      detail: `${usage.members} ${usage.members === 1 ? 'member' : 'members'} and ${usage.pendingInvitations} pending ${usage.pendingInvitations === 1 ? 'invitation' : 'invitations'}`,
    },
    { name: 'Saved reports', used: usage.reports, limit: limits.reports },
    { name: 'Workflows', used: usage.workflows, limit: limits.workflows },
    {
      name: 'Contact emails this UTC month',
      used: usage.monthlyEmails,
      limit: limits.monthlyEmails,
    },
  ];
  return (
    <section className="billing-panel" aria-labelledby="billing-usage">
      <h2 id="billing-usage">Workspace usage</h2>
      <ul className="billing-usage">
        {entries.map(({ name, used, limit, detail }) => (
          <li key={name}>
            <span>{name}</span>
            <strong>
              {used.toLocaleString()} of {limit.toLocaleString()}
            </strong>
            <progress
              aria-label={name}
              value={Math.min(used, limit)}
              max={limit}
            />
            {detail && <p className="billing-note">{detail}</p>}
            {used > limit && (
              <p className="billing-note">Over the current plan limit.</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PlanComparison() {
  return (
    <section className="billing-panel" aria-labelledby="billing-plans">
      <h2 id="billing-plans">Compare plans</h2>
      <div className="billing-comparison">
        {(['FREE', 'PRO'] as const).map((key) => {
          const plan = WORKSPACE_PLANS[key];
          return (
            <article key={key}>
              <h3>{key === 'FREE' ? 'Free' : 'Pro'}</h3>
              <ul>
                <li>{plan.seats} workspace seats</li>
                <li>
                  {plan.reports} saved reports and {plan.workflows} workflows
                </li>
                <li>
                  {plan.monthlyEmails.toLocaleString()} contact emails per UTC
                  month
                </li>
                {plan.scheduledReports && (
                  <li>Scheduled reports and workflow webhooks</li>
                )}
              </ul>
            </article>
          );
        })}
      </div>
    </section>
  );
}
