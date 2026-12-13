import { z } from 'zod';

export const TRIAL_DAYS = 14;
export const billingCycleSchema = z.enum(['MONTHLY', 'ANNUAL']);
export const billingStatusSchema = z.enum([
  'NONE',
  'ACTIVE',
  'TRIALING',
  'PAST_DUE',
  'UNPAID',
  'CANCELED',
  'INCOMPLETE',
  'INCOMPLETE_EXPIRED',
  'PAUSED',
  'UNRECOGNIZED',
]);
export const WORKSPACE_PLANS = {
  FREE: {
    seats: 3,
    reports: 5,
    workflows: 3,
    monthlyEmails: 100,
    scheduledReports: false,
    workflowWebhooks: false,
  },
  PRO: {
    seats: 25,
    reports: 50,
    workflows: 50,
    monthlyEmails: 2000,
    scheduledReports: true,
    workflowWebhooks: true,
  },
} as const;
export type WorkspacePlan = keyof typeof WORKSPACE_PLANS;
export type BillingCycle = z.infer<typeof billingCycleSchema>;
export type BillingStatus = z.infer<typeof billingStatusSchema>;
const count = z.number().int().nonnegative();
const planSchema = z.strictObject({
  seats: count,
  reports: count,
  workflows: count,
  monthlyEmails: count,
  scheduledReports: z.boolean(),
  workflowWebhooks: z.boolean(),
});
export const billingViewSchema = z.strictObject({
  plan: z.enum(['FREE', 'PRO']),
  source: z.enum(['FREE', 'TRIAL', 'SUBSCRIPTION']),
  status: billingStatusSchema,
  trialEndsAt: z.iso.datetime(),
  currentPeriodEnd: z.iso.datetime().nullable(),
  cycle: billingCycleSchema.nullable(),
  cancelAtPeriodEnd: z.boolean(),
  paymentMode: z.enum(['DISABLED', 'TEST', 'LIVE']),
  hasCustomer: z.boolean(),
  canCheckout: z.boolean(),
  pendingCheckout: z
    .strictObject({ cycle: billingCycleSchema, expiresAt: z.iso.datetime() })
    .nullable(),
  limits: planSchema,
  usage: z.strictObject({
    members: count,
    pendingInvitations: count,
    reports: count,
    workflows: count,
    monthlyEmails: count,
  }),
});
export const checkoutInputSchema = z.strictObject({
  cycle: billingCycleSchema,
});
export const billingCommandSchema = z.strictObject({});
export const billingLinkSchema = z.strictObject({
  url: z.url().refine((value) => {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      !url.port &&
      !url.username &&
      !url.password &&
      ['checkout.stripe.com', 'billing.stripe.com'].includes(url.hostname)
    );
  }),
});
export const billingInvoicesSchema = z.strictObject({
  invoices: z.array(
    z.strictObject({
      id: z.string(),
      number: z.string().nullable(),
      status: z.enum(['draft', 'open', 'paid', 'uncollectible', 'void']),
      currency: z.string().regex(/^[a-z]{3}$/),
      total: z.number().int(),
      paid: count,
      createdAt: z.iso.datetime(),
    }),
  ),
});
export const billingErrorCodeSchema = z.enum([
  'PLAN_LIMIT',
  'PLAN_REQUIRED',
  'PAYMENTS_UNAVAILABLE',
  'BILLING_CONFLICT',
  'INVALID_PAYMENT_EVENT',
]);
export type BillingView = z.infer<typeof billingViewSchema>;
export type BillingStatusCode = z.infer<typeof billingErrorCodeSchema>;
