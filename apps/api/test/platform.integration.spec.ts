import { randomUUID } from 'node:crypto';
import {
  platformOverviewSchema,
  platformWorkspaceSchema,
  platformWorkspacesSchema,
  type PlatformIntent,
} from '@crm/contracts';
import { parseEnvironment } from '../src/config/environment.js';
import { WebhookWorker } from '../src/integrations/webhook-worker.js';
import { MailService } from '../src/mail/mail.service.js';
import { ReportScheduler } from '../src/reporting/report-scheduler.js';
import { WorkflowRunner } from '../src/workflows/workflow-runner.js';
import { SettingsFixture } from './settings-fixture.js';

describe('platform administration', () => {
  const f = new SettingsFixture();
  const base = '/api/v1/platform';
  const workspacePath = () => 'platform/workspaces/' + f.organizations[0]!;
  const allow = (role: 'SUPPORT' | 'ADMIN') => {
    f.config.PLATFORM_OPERATORS = [{ userId: f.users[2]!, role }];
  };
  const action = (intent: PlatformIntent, revision: number) =>
    f.mutate(
      2,
      workspacePath() + '/actions',
      {
        intent,
        revision,
        reason: 'SERVICE_MAINTENANCE',
      },
      'post',
    );

  beforeAll(() => f.start());
  beforeEach(async () => {
    f.config.PLATFORM_OPERATORS = [];
    await f.seed();
  });
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  it('rejects invalid operator roles and duplicate account IDs at startup', () => {
    const userId = randomUUID();
    for (const directory of [
      'invalid json',
      JSON.stringify([{ userId, role: 'OWNER' }]),
      JSON.stringify([
        { userId, role: 'SUPPORT' },
        { userId: userId.toUpperCase(), role: 'ADMIN' },
      ]),
    ]) {
      expect(() =>
        parseEnvironment({ ...process.env, PLATFORM_OPERATORS: directory }),
      ).toThrow('PLATFORM_OPERATORS');
    }
  });

  it('keeps workspace ownership and operator support inside their respective scopes', async () => {
    const owner = await f.agent();
    await owner
      .get(base + '/access')
      .expect(200)
      .expect('Cache-Control', 'no-store')
      .expect({ role: null });
    await owner
      .get(base + '/workspaces')
      .expect(403)
      .expect(({ body }) => {
        expect(body.code).toBe('PLATFORM_FORBIDDEN');
      });
    allow('SUPPORT');
    const support = await f.agent(2);
    await support
      .get(base + '/access')
      .expect(200)
      .expect({ role: 'SUPPORT' });
    await support
      .get(base + '/overview')
      .expect(200)
      .expect(({ body }) => {
        expect(
          platformOverviewSchema.parse(body).workspaces,
        ).toBeGreaterThanOrEqual(2);
      });
    await support
      .get(base + '/workspaces')
      .query({ q: 'SETTINGS WORKSPACE 0' })
      .expect(200)
      .expect(({ body }) => {
        expect(
          platformWorkspacesSchema.parse(body).workspaces.map((row) => row.id),
        ).toContain(f.organizations[0]);
      });
    await support
      .get('/api/v1/' + workspacePath())
      .expect(200)
      .expect(({ body }) => {
        expect(platformWorkspaceSchema.parse(body).workspace).toMatchObject({
          id: f.organizations[0],
          members: 2,
          plan: 'PRO',
        });
        expect(JSON.stringify(body)).not.toContain(f.emails[0]);
      });
    await support.get('/api/v1/' + f.path('leads')).expect(404);
    expect((await action('SUSPEND', 0)).body.code).toBe('PLATFORM_FORBIDDEN');
    f.config.PLATFORM_OPERATORS = [];
    await support.get(base + '/overview').expect(403);
  });

  it('suspends and restores access with a revision check and workspace audit', async () => {
    allow('ADMIN');
    const admin = await f.agent(2);
    const owner = await f.agent();
    await admin
      .post('/api/v1/' + workspacePath() + '/actions')
      .send({ intent: 'SUSPEND', revision: 0 })
      .expect(403);
    expect((await action('SUSPEND', 0)).status).toBe(200);
    expect((await action('RESTORE', 0)).body.code).toBe('PLATFORM_CONFLICT');
    await owner
      .get('/api/v1/' + f.path('leads'))
      .expect(423)
      .expect(({ body }) => {
        expect(body.code).toBe('WORKSPACE_SUSPENDED');
      });
    await owner.get('/api/v1/' + f.path('billing')).expect(423);
    await owner
      .get('/api/v1/auth/session')
      .expect(200)
      .expect(({ body }) => {
        expect(body.user.id).toBe(f.users[0]);
      });
    await owner
      .get('/api/v1/organizations')
      .expect(200)
      .expect(({ body }) => {
        expect(body.activeOrganization).toBeNull();
        expect(body.organizations[0].suspendedAt).toEqual(expect.any(String));
      });
    const select = () =>
      f.mutate(
        0,
        'organizations/active',
        { organizationId: f.organizations[0] },
        'put',
      );
    expect((await select()).status).toBe(423);
    await admin
      .get('/api/v1/' + f.path('leads', f.organizations[1]))
      .expect(200);
    await admin
      .get(base + '/workspaces')
      .query({ state: 'suspended' })
      .expect(200)
      .expect(({ body }) => {
        expect(
          platformWorkspacesSchema.parse(body).workspaces.map((row) => row.id),
        ).toContain(f.organizations[0]);
      });
    expect((await action('RESTORE', 1)).status).toBe(200);
    expect((await select()).status).toBe(200);
    await owner.get('/api/v1/' + f.path('leads')).expect(200);
    await admin
      .get('/api/v1/' + workspacePath())
      .expect(200)
      .expect(({ body }) => {
        const { workspace, activity } = platformWorkspaceSchema.parse(body);
        expect(workspace).toMatchObject({ revision: 2, suspendedAt: null });
        expect(
          activity.map(({ label, reason }) => ({ label, reason })),
        ).toEqual([
          { label: 'Workspace restored', reason: 'SERVICE_MAINTENANCE' },
          { label: 'Workspace suspended', reason: 'SERVICE_MAINTENANCE' },
        ]);
      });
  });

  it('keeps scheduled reports due while paused and resumes them after an operator action', async () => {
    allow('ADMIN');
    const created = await f.mutate(
      0,
      f.path('reports'),
      {
        name: 'Lead activity',
        kind: 'LEAD_SOURCE',
        days: 30,
        pinned: false,
        schedule: 'DAILY',
      },
      'post',
    );
    expect(created.status).toBe(201);
    const id = created.body.report.id as string;
    expect((await action('PAUSE_REPORTS', 0)).status).toBe(200);
    const dueAt = new Date(0);
    await f.db.savedReport.update({
      where: { id },
      data: { nextRunAt: dueAt },
    });
    const scheduler = f.app.get(ReportScheduler);
    await scheduler.flush();
    expect(await f.db.savedReport.findUnique({ where: { id } })).toMatchObject({
      lastRunAt: null,
      nextRunAt: dueAt,
    });
    await (
      await f.agent()
    )
      .get('/api/v1/' + f.path('reports/' + id + '/result'))
      .expect(200);
    expect((await action('RESUME_REPORTS', 1)).status).toBe(200);
    await scheduler.flush();
    expect(await f.db.savedReport.findUnique({ where: { id } })).toMatchObject({
      lastRunAt: expect.any(Date),
      nextRunAt: expect.any(Date),
    });
  });

  it('holds queued workflows, webhooks and workspace email without consuming attempts', async () => {
    allow('ADMIN');
    const organizationId = f.organizations[0]!;
    const workflow = await f.db.workflow.create({
      data: {
        organizationId,
        name: 'Held workflow',
        trigger: 'LEAD_CREATED',
        definition: {},
      },
    });
    const run = await f.db.workflowRun.create({
      data: {
        organizationId,
        workflowId: workflow.id,
        workflowRevision: 0,
        sourceKey: randomUUID(),
        recordKind: 'lead',
        recordId: randomUUID(),
        availableAt: new Date('2099-01-01'),
      },
    });
    const webhook = await f.db.webhookDelivery.create({
      data: {
        organizationId,
        runId: run.id,
        targetKey: 'test',
        targetHash: 'unavailable',
        availableAt: new Date('2099-01-01'),
      },
    });
    const contact = await f.mutate(
      0,
      f.path('contacts'),
      { firstName: 'Avery', email: 'avery@example.test' },
      'post',
    );
    expect(contact.status).toBe(201);
    const template = await f.mutate(
      0,
      f.path('integrations/templates'),
      {
        name: 'Held message',
        subject: 'Hello',
        body: 'Welcome to the workspace.',
      },
      'post',
    );
    expect(template.status).toBe(201);
    const queued = await f.mutate(
      0,
      f.path('integrations/email'),
      {
        contactId: contact.body.contact.id,
        templateId: template.body.template.id,
        contactRevision: 0,
        templateRevision: 0,
        requestKey: randomUUID(),
      },
      'post',
    );
    expect(queued.status).toBe(201);
    const email = await f.db.mailDelivery.findUniqueOrThrow({
      where: { id: queued.body.message.id },
    });
    expect((await action('PAUSE_WEBHOOKS', 0)).status).toBe(200);
    expect((await action('SUSPEND', 1)).status).toBe(200);
    const dueAt = new Date(0);
    await f.db.workflowRun.update({
      where: { id: run.id },
      data: { availableAt: dueAt },
    });
    await f.db.webhookDelivery.update({
      where: { id: webhook.id },
      data: { availableAt: dueAt },
    });
    await f.app.get(WorkflowRunner).flush();
    await f.app.get(WebhookWorker).flush();
    await f.app.get(MailService).flush();
    expect(
      await f.db.workflowRun.findUnique({ where: { id: run.id } }),
    ).toMatchObject({ status: 'QUEUED', attempts: 0, availableAt: dueAt });
    expect(
      await f.db.webhookDelivery.findUnique({ where: { id: webhook.id } }),
    ).toMatchObject({ status: 'QUEUED', attempts: 0, availableAt: dueAt });
    expect(
      await f.db.mailDelivery.findUnique({ where: { id: email.id } }),
    ).toMatchObject({ sentAt: null, attempts: 0, payload: email.payload });
    expect((await action('RESTORE', 2)).status).toBe(200);
    await f.app.get(WorkflowRunner).flush();
    await f.app.get(WebhookWorker).flush();
    expect(
      await f.db.workflowRun.findUnique({ where: { id: run.id } }),
    ).toMatchObject({ status: 'CANCELLED' });
    expect(
      await f.db.webhookDelivery.findUnique({ where: { id: webhook.id } }),
    ).toMatchObject({ status: 'QUEUED', attempts: 0 });
    expect((await action('RESUME_WEBHOOKS', 3)).status).toBe(200);
    await f.app.get(WebhookWorker).flush();
    expect(
      await f.db.webhookDelivery.findUnique({ where: { id: webhook.id } }),
    ).toMatchObject({ status: 'CANCELLED' });
  });

  it('allows a single active trial extension under concurrent requests', async () => {
    allow('ADMIN');
    const where = { organizationId: f.organizations[0]! };
    const before = await f.db.workspaceBilling.findUniqueOrThrow({ where });
    const responses = await Promise.all([
      action('EXTEND_TRIAL', 0),
      action('EXTEND_TRIAL', 0),
    ]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    const after = await f.db.workspaceBilling.findUniqueOrThrow({ where });
    expect(after.trialEndsAt.getTime() - before.trialEndsAt.getTime()).toBe(
      7 * 86_400_000,
    );
    expect(after.trialExtendedAt).toBeInstanceOf(Date);
    expect((await action('EXTEND_TRIAL', 1)).body.code).toBe(
      'PLATFORM_ACTION_UNAVAILABLE',
    );
    expect((await action('REFRESH_SUBSCRIPTION', 1)).body.code).toBe(
      'PLATFORM_ACTION_UNAVAILABLE',
    );
    expect(
      await f.db.auditLog.count({
        where: { ...where, action: 'platform.trial_extended' },
      }),
    ).toBe(1);
  });
});
