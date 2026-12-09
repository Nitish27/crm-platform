import { createHmac } from 'node:crypto';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import { once } from 'node:events';
import { ReportScheduler } from '../src/reporting/report-scheduler.js';
import { WebhookTargets } from '../src/integrations/webhook-targets.js';
import { WebhookWorker } from '../src/integrations/webhook-worker.js';
import { WorkflowRunner } from '../src/workflows/workflow-runner.js';
import { SettingsFixture } from './settings-fixture.js';

describe('workspace integrations and reporting', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  it('builds a scoped source report and exports spreadsheet-safe data', async () => {
    for (const [actor, source] of [
      [0, '=Example'],
      [0, 'Referral'],
      [2, 'Private source'],
    ] as const) {
      const response = await f.mutate(
        actor,
        f.path('leads', f.organizations[actor === 2 ? 1 : 0]!),
        { firstName: 'Alex', source },
        'post',
      );
      expect(response.status).toBe(201);
    }
    const input = {
      name: 'Lead sources',
      kind: 'LEAD_SOURCE',
      days: 30,
      pinned: true,
      schedule: 'DAILY',
    };
    expect((await f.mutate(1, f.path('reports'), input, 'post')).status).toBe(
      403,
    );
    const created = await f.mutate(0, f.path('reports'), input, 'post');
    expect(created.status).toBe(201);
    const id = created.body.report.id as string;
    const path = '/api/v1/' + f.path('reports/' + id);
    const agent = await f.agent();
    await agent
      .get(path + '/result')
      .expect(200)
      .expect(({ body }) => {
        expect(body.rows).toHaveLength(2);
        expect(body.rows).toContainEqual({ label: 'Referral', values: [1] });
      });
    const csv = await agent.get(path + '/csv').expect(200);
    expect(csv.text).toContain('"\'=Example"');
    await (await f.agent(2)).get(path + '/result').expect(404);
    await f.db.savedReport.update({
      where: { id },
      data: { nextRunAt: new Date(0) },
    });
    await f.app.get(ReportScheduler).flush();
    await agent
      .get(path + '/snapshot')
      .expect(200)
      .expect(({ body }) => {
        expect(body.snapshot.rows).toHaveLength(2);
      });
    await agent
      .get(path + '/csv?view=snapshot')
      .expect(200)
      .expect(({ text }) => {
        expect(text).toContain('Referral');
      });
    const grant = await f.db.permission.findUniqueOrThrow({
      where: { key: 'leads.read' },
    });
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        permissionId: grant.id,
        roleId: f.roles.get('OWNER')!,
      },
    });
    await agent.get(path + '/snapshot').expect(403);
    await f.db.savedReport.update({
      where: { id },
      data: { nextRunAt: new Date(0) },
    });
    await f.app.get(ReportScheduler).flush();
    expect(await f.db.savedReport.findUnique({ where: { id } })).toMatchObject({
      nextRunAt: null,
    });
  });

  it('queues a templated message idempotently and exports a scoped calendar event', async () => {
    const contact = await f.mutate(
      0,
      f.path('contacts'),
      { firstName: 'Taylor', email: 'taylor@example.test' },
      'post',
    );
    const contactId = contact.body.contact.id as string;
    const template = await f.mutate(
      0,
      f.path('integrations/templates'),
      {
        name: 'Welcome',
        subject: 'Welcome {{firstName}}',
        body: 'Hello {{firstName}}, from {{workspace}}.',
      },
      'post',
    );
    expect(template.status).toBe(201);
    const input = {
      contactId,
      templateId: template.body.template.id,
      contactRevision: 0,
      templateRevision: 0,
      requestKey: crypto.randomUUID(),
    };
    const queue = () =>
      f.mutate(0, f.path('integrations/email'), input, 'post');
    const sends = await Promise.all([queue(), queue()]);
    expect(sends.map(({ status }) => status)).toEqual([201, 201]);
    expect(sends[0]!.body.message.id).toBe(sends[1]!.body.message.id);
    const stored = await f.db.mailDelivery.findUniqueOrThrow({
      where: { id: sends[0]!.body.message.id },
    });
    expect(stored.payload).toEqual(expect.any(String));
    expect(stored.payload).not.toContain('taylor@example.test');
    expect(
      (
        await f.mutate(
          0,
          f.path('integrations/email'),
          { ...input, contactRevision: 1, requestKey: crypto.randomUUID() },
          'post',
        )
      ).status,
    ).toBe(409);
    const meeting = await f.mutate(
      0,
      f.path('integrations/meetings'),
      {
        contactId,
        title: 'Review, scope',
        description: 'Agenda\nNext steps',
        startsAt: '2027-05-02T15:00:00Z',
        endsAt: '2027-05-02T15:30:00Z',
      },
      'post',
    );
    expect(meeting.status).toBe(201);
    const path =
      '/api/v1/' +
      f.path('integrations/meetings/' + meeting.body.meeting.id + '/ics');
    const calendar = await (await f.agent()).get(path).expect(200);
    expect(calendar.headers['content-type']).toContain('text/calendar');
    expect(calendar.text).toContain('DTSTART:20270502T150000Z');
    expect(calendar.text).toContain('SUMMARY:Review\\, scope');
    await (await f.agent(2)).get(path).expect(404);
  });

  it('reports conversion, team outcomes and workspace activity from live records', async () => {
    const organizationId = f.organizations[0]!;
    const lead = await f.mutate(
      0,
      f.path('leads'),
      { firstName: 'Casey', status: 'QUALIFIED' },
      'post',
    );
    expect(lead.status).toBe(201);
    const leadId = lead.body.lead.id as string;
    expect(
      (
        await f.mutate(
          0,
          f.path('activities'),
          {
            kind: 'NOTE',
            record: { kind: 'lead', id: leadId },
            title: 'Summary',
            body: 'Discussed timing.',
          },
          'post',
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await f.mutate(
          0,
          f.path('leads/' + leadId + '/convert'),
          { revision: 0, company: { mode: 'none' } },
          'post',
        )
      ).status,
    ).toBe(200);
    const stage = await f.db.salesStage.findFirstOrThrow({
      where: { organizationId, kind: 'WON' },
    });
    expect(
      (
        await f.mutate(
          0,
          f.path('deals'),
          {
            name: 'Won contract',
            pipelineId: stage.pipelineId,
            stageId: stage.id,
          },
          'post',
        )
      ).status,
    ).toBe(201);
    const team = await f.db.team.create({
      data: { organizationId, name: 'Field sales' },
    });
    await f.db.teamMembership.create({
      data: {
        organizationId,
        teamId: team.id,
        organizationMembershipId: f.memberships[0]!,
      },
    });
    const agent = await f.agent();
    for (const [kind, label, values] of [
      ['LEAD_CONVERSION', 'Converted', [1]],
      ['TEAM_DEALS', 'Field sales', [1, 0]],
      ['ACTIVITY', 'Note', [1]],
    ] as const) {
      await agent
        .get('/api/v1/' + f.path('reports/preview'))
        .query({ kind, days: 7 })
        .expect(200)
        .expect(({ body }) => {
          expect(body.rows).toContainEqual({ label, values });
        });
    }
  });

  it('uses scoped destinations and retries signed workflow deliveries with a stable delivery ID', async () => {
    const receipts: { body: string; headers: IncomingHttpHeaders }[] = [];
    const server = createServer((request, response) => {
      request.setEncoding('utf8');
      let body = '';
      request.on('data', (chunk: string) => {
        body += chunk;
      });
      request.on('end', () => {
        receipts.push({ body, headers: request.headers });
        response.writeHead(receipts.length === 1 ? 503 : 204).end();
      });
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string')
      throw new Error('Fixture port unavailable');
    const secret = 'a'.repeat(64);
    const organizationId = f.organizations[0]!;
    const registered = new WebhookTargets({
      ...f.config,
      WEBHOOK_TARGETS: JSON.stringify([
        {
          organizationId,
          key: 'test-hook',
          label: 'Test endpoint',
          secret,
          url: 'http://127.0.0.1:' + address.port,
        },
      ]),
    });
    const targets = f.app.get(WebhookTargets);
    const get = targets.get;
    const list = targets.list;
    targets.get = registered.get.bind(registered);
    targets.list = registered.list.bind(registered);
    try {
      const def = {
        trigger: { kind: 'LEAD_CREATED', status: null },
        actions: [{ kind: 'SEND_WEBHOOK', targetKey: 'test-hook' }],
        requireApproval: false,
        delayMinutes: 0,
      };
      const agent = await f.agent();
      await agent
        .get('/api/v1/' + f.path('integrations/webhook-targets'))
        .expect(200)
        .expect(({ body }) => {
          expect(body).toEqual({
            targets: [{ key: 'test-hook', label: 'Test endpoint' }],
          });
        });
      const foreign = f.path('workflows', f.organizations[1]!);
      expect(
        (
          await f.mutate(
            2,
            foreign,
            { name: 'Unavailable hook', definition: def },
            'post',
          )
        ).status,
      ).toBe(404);
      const workflow = await f.mutate(
        0,
        f.path('workflows'),
        { name: 'Webhook workflow', definition: def },
        'post',
      );
      expect(workflow.status).toBe(201);
      const id = workflow.body.workflow.id as string;
      expect(
        (
          await f.mutate(0, f.path('workflows/' + id + '/state'), {
            revision: 0,
            enabled: true,
          })
        ).status,
      ).toBe(200);
      const lead = await f.mutate(
        0,
        f.path('leads'),
        { firstName: 'Private lead name' },
        'post',
      );
      expect(lead.status).toBe(201);
      const workflowRunner = f.app.get(WorkflowRunner);
      const webhookWorker = f.app.get(WebhookWorker);
      for (let pass = 0; pass < 5 && receipts.length === 0; pass++) {
        await workflowRunner.flush();
        await webhookWorker.flush();
      }
      const queued = await f.db.webhookDelivery.findFirstOrThrow({
        where: { organizationId },
      });
      expect(queued).toMatchObject({ status: 'QUEUED', attempts: 1 });
      await f.db.webhookDelivery.update({
        where: { id: queued.id },
        data: { availableAt: new Date(0) },
      });
      for (let pass = 0; pass < 5 && receipts.length < 2; pass++)
        await webhookWorker.flush();
      expect(receipts).toHaveLength(2);
      for (const { body, headers } of receipts) {
        expect(headers['x-crm-delivery']).toBe(queued.id);
        expect(headers['x-crm-signature']).toBe(
          'sha256=' +
            createHmac('sha256', Buffer.from(secret, 'hex'))
              .update(headers['x-crm-timestamp'] + '.' + body)
              .digest('hex'),
        );
        expect(JSON.parse(body)).toMatchObject({
          event: 'workflow.completed',
          deliveryId: queued.id,
          workflowId: id,
          recordId: lead.body.lead.id,
        });
        expect(body).not.toContain('Private lead name');
      }
      expect(
        await f.db.webhookDelivery.findUnique({ where: { id: queued.id } }),
      ).toMatchObject({ status: 'DELIVERED', attempts: 2 });
    } finally {
      targets.get = get;
      targets.list = list;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
