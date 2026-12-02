import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { planError } from './entitlements.js';
import { stripeCustomerId } from './stripe-provider.js';

const envelope = z.object({
  id: z.string().regex(/^evt_[A-Za-z0-9_]{1,110}$/),
  type: z.string(),
  livemode: z.boolean(),
  data: z.object({ object: z.unknown() }),
});
const subscriptionEvent = z.object({
  object: z.literal('subscription'),
  customer: stripeCustomerId,
});
const supported = new Set([
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.paused',
  'customer.subscription.resumed',
]);

export function readStripeEvent(
  body: unknown,
  header: string | undefined,
  secret: string,
  live: boolean,
  now = Date.now(),
) {
  const invalid = () =>
    planError(
      'INVALID_PAYMENT_EVENT',
      400,
      'The payment event could not be verified.',
    );
  if (!Buffer.isBuffer(body) || !header || header.length > 8192)
    throw invalid();
  const values = header.split(',').map((part) => part.split('='));
  const timestamps = values.filter(([key]) => key === 't');
  const time = timestamps[0]?.[1];
  if (
    timestamps.length !== 1 ||
    !time ||
    !/^\d{1,12}$/.test(time) ||
    Math.abs(now / 1000 - Number(time)) > 300
  )
    throw invalid();
  const expected = createHmac('sha256', secret)
    .update(time + '.')
    .update(body)
    .digest();
  if (
    !values.some(
      ([key, signature]) =>
        key === 'v1' &&
        signature &&
        /^[a-f0-9]{64}$/.test(signature) &&
        timingSafeEqual(expected, Buffer.from(signature, 'hex')),
    )
  )
    throw invalid();
  let value: unknown;
  try {
    value = JSON.parse(body.toString('utf8'));
  } catch {
    throw invalid();
  }
  const event = envelope.safeParse(value);
  if (!event.success || event.data.livemode !== live) throw invalid();
  if (!supported.has(event.data.type)) return null;
  const object = subscriptionEvent.safeParse(event.data.data.object);
  if (!object.success) throw invalid();
  return { id: event.data.id, customer: object.data.customer };
}
