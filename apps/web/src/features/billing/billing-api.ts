import { queryOptions } from '@tanstack/react-query';
import {
  billingInvoicesSchema,
  billingLinkSchema,
  billingViewSchema,
  successSchema,
  type BillingCycle,
} from '@crm/contracts';
import { authenticatedMutation, readApi } from '../auth/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmReadKey } from '../crm/queries';

const root = (context: CollaborationContext) =>
  `organizations/${encodeURIComponent(context.organizationId)}/billing`;
const key = (context: CollaborationContext) => [
  ...crmReadKey(context),
  'billing',
  context.access.membershipId,
];
export const billingOptions = (context: CollaborationContext) =>
  queryOptions({
    queryKey: key(context),
    queryFn: ({ signal }) => readApi(root(context), billingViewSchema, signal),
    retry: false,
  });
export const invoiceOptions = (context: CollaborationContext) =>
  queryOptions({
    queryKey: [...key(context), 'invoices'],
    queryFn: ({ signal }) =>
      readApi(root(context) + '/invoices', billingInvoicesSchema, signal),
    retry: false,
  });
export const openCheckout = (
  context: CollaborationContext,
  cycle: BillingCycle,
) =>
  authenticatedMutation(
    root(context) + '/checkout',
    { cycle },
    billingLinkSchema,
  );
export const openPortal = (context: CollaborationContext) =>
  authenticatedMutation(root(context) + '/portal', {}, billingLinkSchema);
export const refreshBilling = (context: CollaborationContext) =>
  authenticatedMutation(root(context) + '/sync', {}, successSchema);
