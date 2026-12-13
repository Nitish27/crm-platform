# Commercialization

Open **Settings → Billing** in an active workspace. Owners and Admins can see the plan, usage, and recent invoices. Owners can open checkout or the billing portal and refresh payment status.

New workspaces start a 14-day Pro trial without entering card details. Existing workspaces receive the same trial window from the billing migration. Trial expiry moves the workspace to Free automatically. A confirmed Pro subscription replaces the trial.

| Limit or feature                    | Free | Pro and Pro trial |
| ----------------------------------- | ---- | ----------------- |
| Workspace seats                     | 3    | 25                |
| Saved reports                       | 5    | 50                |
| Saved workflows                     | 3    | 50                |
| Contact emails queued per UTC month | 100  | 2,000             |
| Scheduled report snapshots          |      | Included          |
| Workflow webhook actions            |      | Included          |

Pending invitations reserve seats until accepted, revoked, or expired. Invitation acceptance also checks the number of current members. The application checks limits in the same locked transaction as each new invitation, report, workflow, or email. Paused workflows count toward the saved workflow limit. Contact emails also have an hourly delivery safeguard.

Downgrades preserve existing CRM records and configuration. Over-limit workspaces can view and edit existing records and are blocked from adding resources above the current cap. Scheduled reports pause at their next due run when Pro access ends. After restoring Pro, save the report to resume its schedule. The workflow runner skips webhook rules when Pro access has ended and cancels undelivered webhook jobs that lose eligibility.

## Subscription and invoices

Choose a monthly or annual Pro cycle and review the price and terms in Stripe Checkout. A workspace can continue an existing checkout for the reserved cycle until the link expires. Stripe handles payment details, and the CRM uses the workspace’s Stripe customer and subscription status to determine access. A checkout return displays a status message while signed Stripe events or **Refresh billing** confirm the subscription. [Stripe Checkout](https://docs.stripe.com/api/checkout/sessions/create)

Use **Open billing portal** for payment methods, invoice files, changes between monthly and annual billing, or cancellation. The Stripe portal settings control the available actions. Cancellations scheduled for period end retain access through the confirmed period. A past-due, unpaid, or ended subscription falls back to Free. The CRM shows recent invoice amounts and status for the mapped customer. [Stripe customer portal](https://docs.stripe.com/customer-management/integrate-customer-portal)

Plans use a fixed workspace subscription price with seat and usage allowances. Per-seat pricing and metered charges remain future billing work.

## Configure Stripe

Set all four variables together in the API environment. Payments are disabled by default, and local environments accept sandbox keys.

| Variable                   | Value                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `STRIPE_SECRET_KEY`        | Server-side Stripe API key with access to customers, recurring prices, Checkout, subscriptions, the portal, and invoices |
| `STRIPE_WEBHOOK_SECRET`    | Signing secret for the Stripe endpoint or local event listener                                                           |
| `STRIPE_PRO_MONTHLY_PRICE` | Active fixed-price monthly Pro price ID                                                                                  |
| `STRIPE_PRO_ANNUAL_PRICE`  | Active fixed-price annual Pro price ID                                                                                   |

Configure the Stripe billing portal with the two Pro prices and quantity one. Keep sandbox payment data isolated from live payment data. Stripe API requests pin version `2025-03-31.basil` and read billing periods from subscription items. [Stripe Prices](https://docs.stripe.com/api/prices/object) · [Subscription item periods](https://docs.stripe.com/changelog/basil/2025-03-31/deprecate-subscription-current-period-start-and-end)

Forward subscription snapshot events to `POST /api/v1/payments/stripe/webhook`. Subscribe to `customer.subscription.created`, `updated`, `deleted`, `paused`, and `resumed` under that event prefix. The endpoint verifies the raw body, signing timestamp, and account mode. Each accepted event refreshes the current subscription from Stripe, and repeat deliveries reuse the recorded event ID. [Stripe webhook setup](https://docs.stripe.com/webhooks)
