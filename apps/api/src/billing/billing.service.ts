import { randomUUID } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  billingCycleSchema,
  billingStatusSchema,
  type BillingCycle,
  type BillingView,
} from '@crm/contracts';
import { writeAudit } from '../audit/audit-writer.js';
import {
  AuthorizationService,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  lockOrganization,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { Prisma, type WorkspaceBilling } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import {
  activePlan,
  monthStart,
  paidAccess,
  pendingScope,
  planError,
} from './entitlements.js';
import { endedSubscription, StripeProvider } from './stripe-provider.js';

const checkoutAvailable = (row: WorkspaceBilling) =>
  !row.stripeSubscriptionId || endedSubscription(row.status);
const conflict = (detail: string) => planError('BILLING_CONFLICT', 409, detail);
const clearCheckout = {
  checkoutKey: null,
  checkoutCycle: null,
  checkoutExpiresAt: null,
};

@Injectable()
export class BillingService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
    @Inject(StripeProvider) private readonly stripe: StripeProvider,
  ) {}

  private async find(db: Prisma.TransactionClient, organizationId: string) {
    const row = await db.workspaceBilling.findUnique({
      where: { organizationId },
    });
    if (!row) throw new NotFoundException();
    return row;
  }

  private async readScoped(
    db: Prisma.TransactionClient,
    context: TenantContext,
  ) {
    await this.authorization.require(context, 'billing.read', db);
    const row = await db.workspaceBilling.findFirst({
      where: {
        organizationId: context.organizationId,
        organization: scopedOrganization(context, 'billing.read'),
      },
    });
    if (!row) throw new NotFoundException();
    return row;
  }

  summary(context: TenantContext) {
    return this.database.client.$transaction(
      async (db): Promise<BillingView> => {
        const row = await this.readScoped(db, context);
        const now = new Date();
        const scope = {
          organizationId: context.organizationId,
          organization: scopedOrganization(context, 'billing.read'),
        };
        const members = await db.organizationMembership.count({ where: scope });
        const pendingInvitations = await db.invitation.count({
          where: { ...scope, ...pendingScope(now) },
        });
        const reports = await db.savedReport.count({ where: scope });
        const workflows = await db.workflow.count({ where: scope });
        const monthlyEmails = await db.auditLog.count({
          where: {
            ...scope,
            action: 'integration.email_queued',
            createdAt: { gte: monthStart(now) },
          },
        });
        return {
          ...activePlan(row, now),
          status: billingStatusSchema.parse(row.status),
          trialEndsAt: row.trialEndsAt.toISOString(),
          currentPeriodEnd: row.currentPeriodEnd?.toISOString() ?? null,
          cycle: billingCycleSchema.nullable().parse(row.cycle),
          cancelAtPeriodEnd: row.cancelAtPeriodEnd,
          paymentMode: this.stripe.mode,
          hasCustomer: Boolean(row.stripeCustomerId),
          canCheckout:
            this.stripe.mode !== 'DISABLED' && checkoutAvailable(row),
          pendingCheckout:
            row.checkoutExpiresAt && row.checkoutExpiresAt > now
              ? {
                  cycle: billingCycleSchema.parse(row.checkoutCycle),
                  expiresAt: row.checkoutExpiresAt.toISOString(),
                }
              : null,
          usage: {
            members,
            pendingInvitations,
            reports,
            workflows,
            monthlyEmails,
          },
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async invoices(context: TenantContext) {
    const row = await this.readScoped(this.database.client, context);
    if (!row.stripeCustomerId || this.stripe.mode === 'DISABLED')
      return { invoices: [] };
    return this.stripe.invoices(row.stripeCustomerId);
  }

  async checkout(scope: CollaborationScope, cycle: BillingCycle) {
    const { organizationId, userId } = scope.tenant;
    this.stripe.assertReady();
    const reservation = await this.transactions.run(
      scope,
      'billing.manage',
      async (db) => {
        const row = await this.find(db, organizationId);
        if (!checkoutAvailable(row))
          throw conflict(
            'Open the billing portal to manage the existing subscription.',
          );
        const now = Date.now();
        if (
          row.checkoutKey &&
          row.checkoutExpiresAt &&
          row.checkoutExpiresAt.getTime() + 30_000 > now
        ) {
          if (
            row.checkoutCycle !== cycle ||
            row.checkoutExpiresAt.getTime() <= now
          )
            throw conflict(
              'A checkout is already reserved. Continue that checkout or wait for its link to expire.',
            );
          return {
            key: row.checkoutKey,
            expiresAt: row.checkoutExpiresAt,
            customer: row.stripeCustomerId,
          };
        }
        const expiresAt = new Date(Math.floor(now / 1000) * 1000 + 60 * 60_000);
        const key = randomUUID();
        await db.workspaceBilling.update({
          where: { organizationId },
          data: {
            checkoutKey: key,
            checkoutCycle: cycle,
            checkoutExpiresAt: expiresAt,
          },
        });
        await writeAudit(db, {
          organizationId,
          actorUserId: userId,
          action: 'billing.checkout_started',
          resourceId: organizationId,
          resourceLabel: 'Workspace billing',
        });
        return { key, expiresAt, customer: row.stripeCustomerId };
      },
    );
    const customer =
      reservation.customer ??
      (await this.stripe.createCustomer(organizationId));
    await this.transactions.run(scope, 'billing.manage', async (db) => {
      const row = await this.find(db, organizationId);
      if (
        row.checkoutKey !== reservation.key ||
        (row.stripeCustomerId && row.stripeCustomerId !== customer)
      )
        throw conflict(
          'This checkout reservation changed. Refresh billing and try again.',
        );
      if (!row.stripeCustomerId)
        await db.workspaceBilling.update({
          where: { organizationId },
          data: { stripeCustomerId: customer },
        });
    });
    await this.stripe.checkPrice(cycle);
    const subscriptions = await this.stripe.subscriptions(customer);
    return this.transactions.run(scope, 'billing.manage', async (db) => {
      const row = await this.find(db, organizationId);
      if (
        subscriptions.some(
          (subscription) => !endedSubscription(subscription.status),
        ) ||
        !checkoutAvailable(row)
      )
        throw conflict(
          'The payment provider already has a subscription for this workspace. Refresh billing or open the portal.',
        );
      if (
        row.checkoutKey !== reservation.key ||
        row.stripeCustomerId !== customer ||
        reservation.expiresAt <= new Date()
      )
        throw conflict(
          'This checkout expired or changed. Refresh billing and try again.',
        );
      return this.stripe.checkout({
        organizationId,
        customer,
        cycle,
        key: reservation.key,
        expiresAt: reservation.expiresAt,
      });
    });
  }

  portal(scope: CollaborationScope) {
    return this.transactions.run(scope, 'billing.manage', async (db) => {
      const { organizationId, userId } = scope.tenant;
      const row = await this.find(db, organizationId);
      if (!row.stripeCustomerId)
        throw conflict('Start checkout before opening the billing portal.');
      const link = await this.stripe.portal(row.stripeCustomerId);
      await writeAudit(db, {
        organizationId,
        actorUserId: userId,
        action: 'billing.portal_opened',
        resourceId: organizationId,
        resourceLabel: 'Workspace billing',
      });
      return link;
    });
  }

  sync(scope: CollaborationScope) {
    return this.transactions.run(scope, 'billing.manage', async (db) => {
      const row = await this.find(db, scope.tenant.organizationId);
      if (row.stripeCustomerId)
        await this.reconcile(db, row, row.stripeCustomerId);
      return { ok: true as const };
    });
  }

  async paymentEvent(event: { id: string; customer: string }) {
    const db = this.database.client;
    const billing = await db.workspaceBilling.findUnique({
      where: { stripeCustomerId: event.customer },
      select: { organizationId: true },
    });
    if (!billing) return;
    await db.$transaction(async (tx) => {
      const { organizationId } = billing;
      await lockOrganization(tx, organizationId);
      const row = await this.find(tx, organizationId);
      if (
        row.stripeCustomerId !== event.customer ||
        (await tx.paymentEvent.findUnique({ where: { id: event.id } }))
      )
        return;
      await this.reconcile(tx, row, event.customer);
      await tx.paymentEvent.create({ data: { organizationId, id: event.id } });
    });
  }

  canRefresh(row: Pick<WorkspaceBilling, 'stripeCustomerId'> | null) {
    return Boolean(row?.stripeCustomerId && this.stripe.mode !== 'DISABLED');
  }

  async refreshWorkspaceSubscription(
    db: Prisma.TransactionClient,
    row: WorkspaceBilling,
  ) {
    if (!row.stripeCustomerId || !this.canRefresh(row)) return false;
    await this.reconcile(db, row, row.stripeCustomerId);
    return true;
  }

  private async reconcile(
    db: Prisma.TransactionClient,
    row: WorkspaceBilling,
    customer: string,
  ) {
    // Call under the workspace lock so two deliveries cannot save stale snapshots out of order.
    const subscriptions = await this.stripe.subscriptions(customer);
    const scoped = subscriptions.filter(
      (item) => item.metadata.workspaceId === row.organizationId,
    );
    const running = scoped.filter((item) => !endedSubscription(item.status));
    const selected =
      running.find((item) => item.id === row.stripeSubscriptionId) ??
      running[0] ??
      scoped.find((item) => item.id === row.stripeSubscriptionId) ??
      scoped[0];
    const cycle = selected ? this.stripe.cycle(selected) : null;
    const status = selected
      ? cycle
        ? billingStatusSchema.parse(selected.status.toUpperCase())
        : 'UNRECOGNIZED'
      : 'NONE';
    const period = selected?.items.data[0]?.current_period_end;
    const now = new Date();
    const state = {
      stripeSubscriptionId: selected?.id ?? null,
      cycle,
      status,
      currentPeriodEnd: period ? new Date(period * 1000) : null,
      cancelAtPeriodEnd: selected?.cancel_at_period_end ?? false,
    };
    await db.workspaceBilling.update({
      where: { organizationId: row.organizationId },
      data: {
        ...state,
        ...(running.length ? clearCheckout : {}),
        ...(paidAccess(state, now) && row.trialEndsAt > now
          ? { trialEndsAt: now }
          : {}),
      },
    });
  }
}
