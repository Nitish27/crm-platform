import { createHmac } from 'node:crypto';
import { SettingsFixture } from './settings-fixture.js';
import { ReportScheduler } from '../src/reporting/report-scheduler.js';

describe('workspace billing', () => {
  const f = new SettingsFixture();
  function clearStripeConfig() {
    delete f.config.STRIPE_SECRET_KEY;
    delete f.config.STRIPE_WEBHOOK_SECRET;
    delete f.config.STRIPE_PRO_MONTHLY_PRICE;
    delete f.config.STRIPE_PRO_ANNUAL_PRICE;
  }
  beforeAll(() => {
    clearStripeConfig();
    return f.start();
  });
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  it('starts a trial and exposes billing only to authorized workspace members', async () => {
    const path = '/api/v1/' + f.path('billing');
    await (
      await f.agent()
    )
      .get(path)
      .expect(200)
      .expect(({ body, headers }) => {
        expect(headers['cache-control']).toContain('no-store');
        expect(body).toMatchObject({
          plan: 'PRO',
          source: 'TRIAL',
          paymentMode: 'DISABLED',
          usage: { members: 2, pendingInvitations: 0 },
        });
      });
    await (await f.agent(1)).get(path).expect(403);
    await (await f.agent(2)).get(path).expect(404);
    expect(
      (
        await f.mutate(
          0,
          f.path('billing/checkout'),
          { cycle: 'ANNUAL' },
          'post',
        )
      ).status,
    ).toBe(503);
  });

  it('applies the Free quotas after trial expiry and serializes concurrent reservations', async () => {
    const organizationId = f.organizations[0]!;
    const report = {
      name: 'Lead sources',
      kind: 'LEAD_SOURCE',
      days: 30,
      pinned: false,
      schedule: 'DAILY',
    };
    const scheduled = await f.mutate(0, f.path('reports'), report, 'post');
    expect(scheduled.status).toBe(201);
    const reportId = scheduled.body.report.id as string;
    await f.db.workspaceBilling.update({
      where: { organizationId },
      data: { trialEndsAt: new Date(0) },
    });
    await (
      await f.agent()
    )
      .get('/api/v1/' + f.path('billing'))
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          plan: 'FREE',
          source: 'FREE',
          limits: { seats: 3, reports: 5, workflows: 3 },
        });
      });
    await f.db.savedReport.update({
      where: { id: reportId },
      data: { nextRunAt: new Date(0) },
    });
    await f.app.get(ReportScheduler).flush();
    expect(
      await f.db.savedReport.findUnique({ where: { id: reportId } }),
    ).toMatchObject({ nextRunAt: null, lastRunAt: null });
    await (
      await f.agent()
    )
      .get('/api/v1/' + f.path('reports/' + reportId + '/result'))
      .expect(200);
    const schedule = await f.mutate(0, f.path('reports'), report, 'post');
    expect(schedule.status).toBe(403);
    expect(schedule.body.code).toBe('PLAN_REQUIRED');
    const webhook = await f.mutate(
      0,
      f.path('workflows'),
      {
        name: 'Webhook',
        definition: {
          trigger: { kind: 'LEAD_CREATED', status: null },
          actions: [{ kind: 'SEND_WEBHOOK', targetKey: 'target' }],
          requireApproval: false,
          delayMinutes: 0,
        },
      },
      'post',
    );
    expect(webhook.status).toBe(403);
    expect(webhook.body.code).toBe('PLAN_REQUIRED');
    const attempts = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        f.mutate(
          0,
          f.path('reports'),
          { ...report, name: 'Report ' + i, schedule: 'NONE' },
          'post',
        ),
      ),
    );
    expect(attempts.map(({ status }) => status).sort()).toEqual([
      201, 201, 201, 201, 409,
    ]);
    expect(attempts.find(({ status }) => status === 409)?.body.code).toBe(
      'PLAN_LIMIT',
    );
    const invites = await Promise.all(
      ['first@example.test', 'second@example.test'].map((email) =>
        f.mutate(
          0,
          f.path('invitations'),
          { email, roleId: f.roles.get('MEMBER') },
          'post',
        ),
      ),
    );
    expect(invites.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(invites.find(({ status }) => status === 409)?.body.code).toBe(
      'PLAN_LIMIT',
    );
  });

  it('reserves checkout, verifies raw events and reconciles provider state without replaying payments', async () => {
    const config = f.config;
    config.STRIPE_SECRET_KEY = 'sk_test_crm_fixture';
    config.STRIPE_WEBHOOK_SECRET = 'whsec_crm_fixture';
    config.STRIPE_PRO_MONTHLY_PRICE = 'price_monthly';
    config.STRIPE_PRO_ANNUAL_PRICE = 'price_annual';
    const previousFetch = globalThis.fetch;
    const org = f.organizations[0]!;
    const customer = 'cus_crm_fixture';
    const apiRequests: {
      endpoint: string;
      key: string | null;
      form: URLSearchParams;
    }[] = [];
    let subscriptions: object[] = [];
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input));
      if (url.origin !== 'https://api.stripe.com')
        return previousFetch(input, init);
      apiRequests.push({
        endpoint: url.pathname,
        key: new Headers(init?.headers).get('Idempotency-Key'),
        form: new URLSearchParams(init?.body as URLSearchParams | undefined),
      });
      switch (url.pathname) {
        case '/v1/customers':
          return Response.json({ id: customer });
        case '/v1/prices/price_annual':
          return Response.json({
            id: 'price_annual',
            active: true,
            livemode: false,
            billing_scheme: 'per_unit',
            unit_amount: 12000,
            recurring: {
              interval: 'year',
              interval_count: 1,
              usage_type: 'licensed',
            },
          });
        case '/v1/subscriptions':
          return Response.json({ data: subscriptions, has_more: false });
        case '/v1/checkout/sessions':
          return Response.json({
            id: 'cs_test_fixture',
            url: 'https://checkout.stripe.com/c/pay/cs_test_fixture',
          });
        case '/v1/billing_portal/sessions':
          return Response.json({
            id: 'bps_fixture',
            url: 'https://billing.stripe.com/p/session/test_fixture',
          });
        case '/v1/invoices':
          return Response.json({
            data: [
              {
                id: 'in_fixture',
                customer,
                number: 'INV-001',
                status: 'paid',
                currency: 'usd',
                total: 12000,
                amount_paid: 12000,
                created: 1760000000,
                customer_email: 'private@example.test',
              },
            ],
          });
        default:
          throw new Error('Unexpected Stripe test operation');
      }
    };
    try {
      await f.db.organizationMembership.update({
        where: { id: f.memberships[1]! },
        data: { roleId: f.roles.get('ADMIN')! },
      });
      await (await f.agent(1)).get('/api/v1/' + f.path('billing')).expect(200);
      expect(
        (
          await f.mutate(
            1,
            f.path('billing/checkout'),
            { cycle: 'ANNUAL' },
            'post',
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await f.mutate(
            2,
            f.path('billing/checkout'),
            { cycle: 'ANNUAL' },
            'post',
          )
        ).status,
      ).toBe(404);
      const start = () =>
        f.mutate(0, f.path('billing/checkout'), { cycle: 'ANNUAL' }, 'post');
      const checkout = await Promise.all([start(), start()]);
      expect(checkout.map(({ status }) => status)).toEqual([200, 200]);
      const sessions = apiRequests.filter(
        ({ endpoint }) => endpoint === '/v1/checkout/sessions',
      );
      expect(sessions).toHaveLength(2);
      expect(sessions[0]?.key).toBe(sessions[1]?.key);
      expect(sessions[0]?.form.get('line_items[0][price]')).toBe(
        'price_annual',
      );
      expect(
        sessions[0]?.form.get('subscription_data[metadata][workspaceId]'),
      ).toBe(org);
      expect(
        (
          await f.mutate(
            0,
            f.path('billing/checkout'),
            { cycle: 'MONTHLY' },
            'post',
          )
        ).status,
      ).toBe(409);
      const agent = await f.agent();
      await agent
        .get('/api/v1/' + f.path('billing'))
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            source: 'TRIAL',
            paymentMode: 'TEST',
            status: 'NONE',
          });
        });
      const subscription = {
        id: 'sub_fixture',
        customer,
        metadata: { workspaceId: org },
        cancel_at_period_end: false,
        items: {
          data: [
            {
              price: { id: 'price_annual' },
              current_period_end: Math.floor(Date.now() / 1000) + 3600,
            },
          ],
        },
      };
      const signed = (id: string, mode = false, useCustomer = customer) => {
        const body = JSON.stringify({
          id,
          livemode: mode,
          type: 'customer.subscription.updated',
          data: {
            object: {
              object: 'subscription',
              customer: useCustomer,
              status: 'incomplete',
            },
          },
        });
        const time = Math.floor(Date.now() / 1000);
        const signature = createHmac('sha256', config.STRIPE_WEBHOOK_SECRET!)
          .update(time + '.' + body)
          .digest('hex');
        return { body, header: `t=${time},v1=${signature}` };
      };
      const deliver = (event: ReturnType<typeof signed>) =>
        agent
          .post('/api/v1/payments/stripe/webhook')
          .set('Content-Type', 'application/json')
          .set('Stripe-Signature', event.header)
          .send(event.body);
      const first = signed('evt_workspace_active');
      await deliver({ ...first, body: first.body + ' ' }).expect(400);
      await deliver(signed('evt_wrong_mode', true)).expect(400);
      await deliver(
        signed('evt_foreign_customer', false, 'cus_foreign'),
      ).expect(200);
      subscriptions = [{ ...subscription, status: 'active' }];
      await deliver(first).expect(200);
      await agent
        .get('/api/v1/' + f.path('billing'))
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            source: 'SUBSCRIPTION',
            plan: 'PRO',
            status: 'ACTIVE',
            cycle: 'ANNUAL',
            pendingCheckout: null,
          });
        });
      expect((await start()).status).toBe(409);
      expect(
        (await f.mutate(0, f.path('billing/portal'), {}, 'post')).status,
      ).toBe(200);
      await agent
        .get('/api/v1/' + f.path('billing/invoices'))
        .expect(200)
        .expect(({ body }) => {
          expect(body.invoices[0]).toMatchObject({
            status: 'paid',
            total: 12000,
            paid: 12000,
            currency: 'usd',
          });
          expect(JSON.stringify(body)).not.toContain('private@example.test');
        });
      subscriptions = [{ ...subscription, status: 'past_due' }];
      await deliver(first).expect(200);
      expect(
        await f.db.workspaceBilling.findUnique({
          where: { organizationId: org },
        }),
      ).toMatchObject({ status: 'ACTIVE' });
      await deliver(signed('evt_workspace_past_due')).expect(200);
      await agent
        .get('/api/v1/' + f.path('billing'))
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            source: 'FREE',
            plan: 'FREE',
            status: 'PAST_DUE',
          });
        });
      expect(
        await f.db.paymentEvent.count({ where: { organizationId: org } }),
      ).toBe(2);
      config.PLATFORM_OPERATORS = [{ userId: f.users[2]!, role: 'ADMIN' }];
      const platformPath = 'platform/workspaces/' + org;
      const requestCount = apiRequests.length;
      subscriptions = [
        {
          ...subscription,
          id: 'sub_unrelated_fixture',
          metadata: { workspaceId: f.organizations[1] },
          status: 'past_due',
        },
        { ...subscription, status: 'active' },
      ];
      expect(
        (
          await f.mutate(
            2,
            platformPath + '/actions',
            {
              intent: 'REFRESH_SUBSCRIPTION',
              reason: 'BILLING_SUPPORT',
              revision: 0,
            },
            'post',
          )
        ).status,
      ).toBe(200);
      expect(
        apiRequests.slice(requestCount).map(({ endpoint }) => endpoint),
      ).toEqual(['/v1/subscriptions']);
      await (
        await f.agent(2)
      )
        .get('/api/v1/' + platformPath)
        .expect(200)
        .expect(({ body, text }) => {
          expect(body.workspace).toMatchObject({
            billingStatus: 'ACTIVE',
            source: 'SUBSCRIPTION',
            revision: 1,
          });
          expect(text).not.toContain(customer);
          expect(text).not.toContain(subscription.id);
        });
    } finally {
      config.PLATFORM_OPERATORS = [];
      globalThis.fetch = previousFetch;
      clearStripeConfig();
    }
  });
});
