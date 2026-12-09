import { SettingsFixture } from './settings-fixture.js';

const question = 'Show lead sources for the last 7 days';
const modelResult = (choice: object) =>
  Response.json({
    status: 'completed',
    output: [
      {
        type: 'message',
        role: 'assistant',
        content: [{ type: 'output_text', text: JSON.stringify(choice) }],
      },
    ],
  });

describe('AI-generated reports', () => {
  const f = new SettingsFixture();
  const realFetch = globalThis.fetch;
  const path = () => f.path('reports/generate');
  const generate = (query = question, actor = 0) =>
    f.mutate(actor, path(), { query }, 'post');
  function enable(
    provider: (init?: RequestInit) => Response | Promise<Response>,
  ) {
    f.config.OPENAI_API_KEY = 'sk-reports-fixture';
    f.config.AI_REPORT_MODEL = 'reports-model-fixture';
    f.config.AI_REPORT_WORKSPACES = [f.organizations[0]!];
    globalThis.fetch = (input, init) =>
      String(input) === 'https://api.openai.com/v1/responses'
        ? Promise.resolve(provider(init))
        : realFetch(input, init);
  }

  beforeAll(() => f.start());
  beforeEach(async () => {
    f.config.AI_REPORT_WORKSPACES = [];
    await f.seed();
  });
  afterEach(async () => {
    globalThis.fetch = realFetch;
    await f.cleanup();
  });
  afterAll(() => f.close());

  it('reports availability and gates generation on workspace opt-in', async () => {
    const owner = await f.agent();
    await owner
      .get('/api/v1/' + path() + '/access')
      .expect(200)
      .expect({ available: false });
    const response = await generate();
    expect(response.status).toBe(503);
    expect(response.body.code).toBe('AI_REPORT_UNAVAILABLE');
  });

  it('generates the same scoped aggregates as the manual preview for a read-only member', async () => {
    const organizationId = f.organizations[0]!;
    await f.db.lead.createMany({
      data: [
        {
          organizationId,
          firstName: 'Private person',
          source: 'Partner network',
        },
        {
          organizationId,
          firstName: 'Another person',
          source: 'Partner network',
        },
        {
          organizationId,
          firstName: 'Out of range',
          source: 'Old source',
          createdAt: new Date('2000-01-01'),
        },
        {
          organizationId: f.organizations[1]!,
          firstName: 'Foreign person',
          source: 'Foreign source',
        },
      ],
    });
    let calls = 0;
    enable((init) => {
      calls++;
      const request = JSON.parse(String(init?.body));
      expect(request).toMatchObject({
        model: 'reports-model-fixture',
        store: false,
        text: { format: { strict: true, name: 'report_configuration' } },
      });
      expect(JSON.parse(request.input)).toEqual({
        query: question,
        allowedKinds: expect.arrayContaining(['LEAD_SOURCE']),
      });
      expect(String(init?.body)).not.toContain(organizationId);
      expect(String(init?.body)).not.toContain('Private person');
      expect(String(init?.body)).not.toContain('Partner network');
      return modelResult({ kind: 'LEAD_SOURCE', days: 7 });
    });
    const member = await f.agent(1);
    await member
      .get('/api/v1/' + path() + '/access')
      .expect(200)
      .expect({ available: true });
    await member
      .post('/api/v1/' + path())
      .send({ query: question })
      .expect(403);
    expect((await generate(question, 2)).status).toBe(404);
    expect((await generate('x'.repeat(301))).status).toBe(400);
    expect(calls).toBe(0);
    const response = await generate(question, 1);
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      name: 'Lead sources · Last 7 days',
      result: {
        kind: 'LEAD_SOURCE',
        days: 7,
        dimension: 'Source',
        metrics: ['Leads'],
        rows: [{ label: 'Partner network', values: [2] }],
        truncated: false,
      },
    });
    const manual = await member
      .get('/api/v1/' + f.path('reports/preview'))
      .query({ kind: 'LEAD_SOURCE', days: '7' })
      .expect(200);
    expect(response.body.result).toEqual({
      ...manual.body,
      generatedAt: expect.any(String),
    });
    expect(await f.db.savedReport.count({ where: { organizationId } })).toBe(0);
    expect(
      (
        await f.mutate(
          1,
          f.path('reports'),
          {
            name: response.body.name,
            kind: 'LEAD_SOURCE',
            days: 7,
            pinned: false,
            schedule: 'NONE',
          },
          'post',
        )
      ).status,
    ).toBe(403);
    const audit = await f.db.auditLog.findFirstOrThrow({
      where: { organizationId, action: 'report.generation_requested' },
    });
    expect(JSON.stringify(audit)).not.toContain(question);
    expect(JSON.stringify(audit)).not.toContain('Partner network');
    expect(calls).toBe(1);
  });

  it('rejects unsupported requests and malformed plans and enforces the generation budget', async () => {
    const choices = [
      { kind: null, days: null },
      {
        kind: 'LEAD_SOURCE',
        days: 7,
        rows: [{ label: 'Invented count', values: [1000] }],
      },
      { kind: 'ACTIVITY', days: 365 },
    ];
    let calls = 0;
    enable(() => modelResult(choices[calls++]!));
    const unsupported = await generate('Email a yearly sales forecast');
    expect(unsupported.status).toBe(422);
    expect(unsupported.body.code).toBe('AI_REPORT_UNSUPPORTED');
    for (const query of [question, 'Show activity for the last year']) {
      const invalid = await generate(query);
      expect(invalid.status).toBe(502);
      expect(invalid.body.code).toBe('AI_REPORT_GENERATION_FAILED');
    }
    await f.db.auditLog.createMany({
      data: Array.from({ length: 17 }, () => ({
        organizationId: f.organizations[0]!,
        action: 'report.generation_requested',
        resourceType: 'report',
      })),
    });
    expect((await generate()).status).toBe(429);
    expect(calls).toBe(3);
  });

  it('filters provider choices and rechecks source grants after generation', async () => {
    const roleId = f.roles.get('MEMBER')!;
    await f.db.rolePermission.deleteMany({
      where: { roleId, permission: { key: 'teams.read' } },
    });
    let markStarted!: () => void;
    let finish!: (response: Response) => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const release = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    enable((init) => {
      const request = JSON.parse(String(init?.body));
      expect(JSON.parse(request.input).allowedKinds).not.toContain(
        'TEAM_DEALS',
      );
      expect(request.text.format.schema.properties.kind.enum).not.toContain(
        'TEAM_DEALS',
      );
      markStarted();
      return release;
    });
    const pending = generate(question, 1);
    await Promise.race([
      started,
      pending.then(({ status }) => {
        throw new Error('Expected provider call, got ' + status);
      }),
    ]);
    try {
      await f.db.rolePermission.deleteMany({
        where: { roleId, permission: { key: 'leads.read' } },
      });
    } finally {
      finish(modelResult({ kind: 'LEAD_SOURCE', days: 7 }));
    }
    expect((await pending).status).toBe(403);
  });
});
