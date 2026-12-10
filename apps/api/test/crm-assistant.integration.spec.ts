import { SettingsFixture } from './settings-fixture.js';

const question =
  'Find contacts named Morgan and show lead sources for the last 7 days.';
const records = {
  tool: 'find_records',
  recordKind: 'contact',
  keywords: 'Morgan',
  owner: null,
  reportKind: null,
  days: null,
};
const report = {
  tool: 'run_report',
  recordKind: null,
  keywords: null,
  owner: null,
  reportKind: 'LEAD_SOURCE',
  days: 7,
};
const responseFor = (steps: object[]) =>
  Response.json({
    status: 'completed',
    output: [
      {
        type: 'message',
        role: 'assistant',
        content: [{ type: 'output_text', text: JSON.stringify({ steps }) }],
      },
    ],
  });

describe('CRM assistant', () => {
  const f = new SettingsFixture();
  const realFetch = globalThis.fetch;
  const path = () => f.path('assistant');
  const ask = (query = question, actor = 0) =>
    f.mutate(actor, path(), { query }, 'post');
  function enable(
    provider: (init?: RequestInit) => Response | Promise<Response>,
  ) {
    f.config.OPENAI_API_KEY = 'sk-assistant-fixture';
    f.config.AI_ASSISTANT_MODEL = 'tool-plan-fixture';
    f.config.AI_ASSISTANT_WORKSPACES = [f.organizations[0]!];
    globalThis.fetch = (input, init) =>
      String(input) === 'https://api.openai.com/v1/responses'
        ? Promise.resolve(provider(init))
        : realFetch(input, init);
  }

  beforeAll(() => f.start());
  beforeEach(async () => {
    f.config.AI_ASSISTANT_WORKSPACES = [];
    await f.seed();
  });
  afterEach(async () => {
    globalThis.fetch = realFetch;
    await f.cleanup();
  });
  afterAll(() => f.close());

  it('requires workspace opt-in', async () => {
    const owner = await f.agent();
    await owner
      .get('/api/v1/' + path() + '/access')
      .expect(200)
      .expect({ available: false });
    const result = await f.mutate(
      0,
      path(),
      { query: 'Find contacts named Morgan' },
      'post',
    );
    expect(result.status).toBe(503);
    expect(result.body.code).toBe('AI_ASSISTANT_UNAVAILABLE');
  });

  it('combines bounded directory and report evidence from the addressed workspace', async () => {
    const organizationId = f.organizations[0]!;
    const contact = await f.db.contact.create({
      data: {
        organizationId,
        firstName: 'Morgan',
        lastName: 'Lee',
        email: 'private@example.test',
      },
    });
    await f.db.contact.create({
      data: {
        organizationId: f.organizations[1]!,
        firstName: 'Morgan',
        lastName: 'Foreign',
      },
    });
    await f.db.lead.createMany({
      data: [
        ...[
          'Referrals',
          'Referrals',
          'Alpha',
          'Bravo',
          'Charlie',
          'Delta',
          'Echo',
          'Foxtrot',
          'Golf',
          'Hotel',
        ].map((source) => ({ organizationId, firstName: 'Lead', source })),
        {
          organizationId: f.organizations[1]!,
          firstName: 'Unrelated',
          source: 'Foreign source',
        },
      ],
    });
    let calls = 0;
    enable((init) => {
      calls++;
      const data = JSON.parse(String(init?.body));
      expect(data).toMatchObject({
        model: 'tool-plan-fixture',
        store: false,
        text: { format: { name: 'crm_assistant_plan', strict: true } },
      });
      expect(JSON.parse(data.input)).toEqual({
        query: question,
        recordKinds: ['lead', 'contact', 'company', 'deal'],
        reportKinds: [
          'LEAD_SOURCE',
          'LEAD_CONVERSION',
          'TEAM_DEALS',
          'ACTIVITY',
        ],
      });
      expect(String(init?.body)).not.toContain('private@example.test');
      expect(String(init?.body)).not.toContain(contact.id);
      return responseFor([records, report]);
    });
    const owner = await f.agent();
    await owner
      .get('/api/v1/' + path() + '/access')
      .expect(200)
      .expect({ available: true });
    await owner
      .post('/api/v1/' + path())
      .send({ query: question })
      .expect(403);
    expect((await ask(question, 2)).status).toBe(404);
    expect((await ask('x'.repeat(501))).status).toBe(400);
    expect(calls).toBe(0);
    const result = await ask();
    expect(result.status).toBe(201);
    expect(result.body.evidence).toHaveLength(2);
    expect(result.body.evidence[0]).toEqual({
      tool: 'find_records',
      filter: { kind: 'contact', keywords: 'Morgan', owner: null },
      records: [
        {
          id: contact.id,
          kind: 'contact',
          name: 'Morgan Lee',
          summary: 'private@example.test',
        },
      ],
      hasMore: false,
    });
    expect(result.body.evidence[1]).toMatchObject({
      tool: 'run_report',
      report: { kind: 'LEAD_SOURCE', days: 7, truncated: true },
    });
    expect(result.body.evidence[1].report.rows).toHaveLength(8);
    expect(result.body.evidence[1].report.rows[0]).toEqual({
      label: 'Referrals',
      values: [2],
    });
    expect(JSON.stringify(result.body)).not.toContain('Foreign');
    expect(await f.db.savedReport.count({ where: { organizationId } })).toBe(0);
    expect(await f.db.workflow.count({ where: { organizationId } })).toBe(0);
    const audit = await f.db.auditLog.findFirstOrThrow({
      where: { organizationId, action: 'directory.assistant_requested' },
    });
    expect(JSON.stringify(audit)).not.toContain(question);
    expect(calls).toBe(1);
  });

  it('rejects unsupported, fabricated, oversized, and duplicate tool plans and enforces the budget', async () => {
    const choices = [
      [],
      [{ ...records, tool: 'execute' }],
      [{ ...records, keywords: 'Invented name' }],
      [records, records],
      [records, report, report, report],
    ];
    let calls = 0;
    enable(() => responseFor(choices[calls++]!));
    const unsupported = await ask('Delete these contacts.');
    expect(unsupported.status).toBe(422);
    expect(unsupported.body.code).toBe('AI_ASSISTANT_UNSUPPORTED');
    for (const [index] of choices.slice(1).entries()) {
      const invalid = await ask();
      expect(invalid.status).toBe(502);
      expect(invalid.body.code).toBe('AI_ASSISTANT_GENERATION_FAILED');
      expect(calls).toBe(index + 2);
    }
    await f.db.auditLog.createMany({
      data: Array.from({ length: 15 }, () => ({
        organizationId: f.organizations[0]!,
        action: 'directory.assistant_requested',
        resourceType: 'directory',
      })),
    });
    expect((await ask()).status).toBe(429);
    expect(calls).toBe(5);
  });

  it('omits inaccessible tools and refuses a plan with an unauthorized report', async () => {
    await f.db.rolePermission.deleteMany({
      where: {
        roleId: f.roles.get('MEMBER')!,
        permission: { key: 'reports.read' },
      },
    });
    enable((init) => {
      const request = JSON.parse(String(init?.body));
      expect(JSON.parse(request.input).reportKinds).toEqual([]);
      expect(
        request.text.format.schema.properties.steps.items.properties.tool.enum,
      ).toEqual(['find_records']);
      return responseFor([records, report]);
    });
    const result = await ask(question, 1);
    expect(result.status).toBe(403);
    expect(result.body).not.toHaveProperty('evidence');
  });

  it('rechecks all source grants after planning before returning any evidence', async () => {
    const roleId = f.roles.get('MEMBER')!;
    let markStarted!: () => void;
    let finish!: (response: Response) => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const release = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    enable(() => {
      markStarted();
      return release;
    });
    const pending = ask(question, 1);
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
      finish(responseFor([records, report]));
    }
    const result = await pending;
    expect(result.status).toBe(403);
    expect(result.body).not.toHaveProperty('evidence');
  });
});
