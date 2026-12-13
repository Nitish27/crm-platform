import { Inject, Injectable } from '@nestjs/common';
import {
  billingLinkSchema,
  type BillingCycle,
  type BillingView,
} from '@crm/contracts';
import { z } from 'zod';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';
import { planError } from './entitlements.js';

export const stripeCustomerId = z.string().regex(/^cus_[a-zA-Z0-9_]{1,110}$/);
const subscription = z.object({
  id: z.string().regex(/^sub_[a-zA-Z0-9_]{1,110}$/),
  customer: stripeCustomerId,
  status: z.enum([
    'incomplete',
    'incomplete_expired',
    'trialing',
    'active',
    'past_due',
    'canceled',
    'unpaid',
    'paused',
  ]),
  metadata: z.record(z.string(), z.string()),
  cancel_at_period_end: z.boolean(),
  items: z.object({
    data: z.array(
      z.object({
        price: z.object({ id: z.string() }),
        current_period_end: z
          .number()
          .int()
          .positive()
          .max(253402300799)
          .nullish(),
      }),
    ),
  }),
});
type Subscription = z.infer<typeof subscription>;
export const endedSubscription = (status: string) =>
  ['canceled', 'incomplete_expired'].includes(status.toLowerCase());
const invoice = z.object({
  id: z.string(),
  number: z.string().nullable(),
  status: z.enum(['draft', 'open', 'paid', 'uncollectible', 'void']).nullable(),
  currency: z.string().regex(/^[a-z]{3}$/),
  total: z.number().int(),
  amount_paid: z.number().int().nonnegative(),
  created: z.number().int().nonnegative().max(253402300799),
});
const hostedLink = z.object(billingLinkSchema.shape);
const subscriptionList = z.object({
  data: z.array(subscription),
  has_more: z.boolean(),
});
function failure() {
  return planError(
    'PAYMENTS_UNAVAILABLE',
    503,
    'The payment provider is temporarily unavailable. Try again shortly.',
  );
}

@Injectable()
export class StripeProvider {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  get mode(): BillingView['paymentMode'] {
    return this.config.STRIPE_SECRET_KEY
      ? /^(?:sk|rk)_live_/.test(this.config.STRIPE_SECRET_KEY)
        ? 'LIVE'
        : 'TEST'
      : 'DISABLED';
  }

  assertReady() {
    if (this.mode === 'DISABLED')
      throw planError(
        'PAYMENTS_UNAVAILABLE',
        503,
        'Stripe payments are not configured for this deployment.',
      );
  }

  private async request<T>(
    path: string,
    schema: z.ZodType<T>,
    form?: URLSearchParams,
    idempotencyKey?: string,
  ) {
    this.assertReady();
    try {
      const response = await fetch('https://api.stripe.com/v1/' + path, {
        method: form ? 'POST' : 'GET',
        headers: {
          Authorization: 'Bearer ' + this.config.STRIPE_SECRET_KEY,
          'Stripe-Version': '2025-03-31.basil',
          ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
        },
        ...(form ? { body: form } : {}),
        redirect: 'error',
        signal: AbortSignal.timeout(3500),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw failure();
      }
      return schema.parse(await response.json());
    } catch {
      throw failure();
    }
  }

  price(cycle: BillingCycle) {
    return cycle === 'MONTHLY'
      ? this.config.STRIPE_PRO_MONTHLY_PRICE!
      : this.config.STRIPE_PRO_ANNUAL_PRICE!;
  }
  async checkPrice(cycle: BillingCycle) {
    const id = this.price(cycle);
    const price = await this.request(
      'prices/' + encodeURIComponent(id),
      z.object({
        id: z.string(),
        active: z.boolean(),
        livemode: z.boolean(),
        billing_scheme: z.string(),
        unit_amount: z.number().int().positive().nullable(),
        recurring: z
          .object({
            interval: z.string(),
            interval_count: z.number(),
            usage_type: z.string(),
          })
          .nullable(),
      }),
    );
    if (
      price.id !== id ||
      !price.active ||
      price.livemode !== (this.mode === 'LIVE') ||
      price.billing_scheme !== 'per_unit' ||
      !price.unit_amount ||
      price.recurring?.interval !== (cycle === 'MONTHLY' ? 'month' : 'year') ||
      price.recurring.interval_count !== 1 ||
      price.recurring.usage_type !== 'licensed'
    )
      throw planError(
        'PAYMENTS_UNAVAILABLE',
        503,
        'The selected billing cycle is temporarily unavailable.',
      );
  }
  cycle(subscription: Subscription): BillingCycle | null {
    if (subscription.items.data.length !== 1) return null;
    const id = subscription.items.data[0]!.price.id;
    if (id === this.price('MONTHLY')) return 'MONTHLY';
    if (id === this.price('ANNUAL')) return 'ANNUAL';
    return null;
  }

  async createCustomer(organizationId: string) {
    const customer = await this.request(
      'customers',
      z.object({ id: stripeCustomerId }),
      new URLSearchParams({ 'metadata[workspaceId]': organizationId }),
      'crm-customer-' + organizationId,
    );
    return customer.id;
  }
  async subscriptions(customer: string): Promise<Subscription[]> {
    const query = new URLSearchParams({
      customer,
      status: 'all',
      limit: '100',
    });
    const rows = await this.request('subscriptions?' + query, subscriptionList);
    if (rows.has_more || rows.data.some((item) => item.customer !== customer))
      throw failure();
    return rows.data;
  }
  checkout(input: {
    organizationId: string;
    customer: string;
    cycle: BillingCycle;
    key: string;
    expiresAt: Date;
  }) {
    const returnTo = new URL('/settings/billing', this.config.WEB_ORIGIN);
    const success = new URL(returnTo);
    success.searchParams.set('checkout', 'returned');
    return this.request(
      'checkout/sessions',
      hostedLink,
      new URLSearchParams({
        mode: 'subscription',
        customer: input.customer,
        client_reference_id: input.organizationId,
        'line_items[0][price]': this.price(input.cycle),
        'line_items[0][quantity]': '1',
        'subscription_data[metadata][workspaceId]': input.organizationId,
        expires_at: Math.floor(input.expiresAt.getTime() / 1000).toString(),
        success_url: success.href,
        cancel_url: returnTo.href,
      }),
      'crm-checkout-' + input.key,
    );
  }
  portal(customer: string) {
    return this.request(
      'billing_portal/sessions',
      hostedLink,
      new URLSearchParams({
        customer,
        return_url: new URL('/settings/billing', this.config.WEB_ORIGIN).href,
      }),
    );
  }
  async invoices(customer: string) {
    const query = new URLSearchParams({ customer, limit: '20' });
    const rows = await this.request(
      'invoices?' + query,
      z.object({
        data: z.array(invoice.extend({ customer: stripeCustomerId })),
      }),
    );
    if (rows.data.some((row) => row.customer !== customer)) throw failure();
    return {
      invoices: rows.data.flatMap((row) =>
        row.status
          ? [
              {
                id: row.id,
                number: row.number,
                status: row.status,
                total: row.total,
                currency: row.currency,
                paid: row.amount_paid,
                createdAt: new Date(row.created * 1000).toISOString(),
              },
            ]
          : [],
      ),
    };
  }
}
