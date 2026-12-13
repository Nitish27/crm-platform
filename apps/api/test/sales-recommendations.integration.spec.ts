import { SettingsFixture } from './settings-fixture.js';

const filters = { month: '2027-01', currency: 'USD' };
const aiResponse = (picks: unknown) =>
  Response.json({
    status: 'completed',
    output: [
      {
        type: 'message',
        role: 'assistant',
        content: [{ type: 'output_text', text: JSON.stringify({ picks }) }],
      },
    ],
  });

describe('AI sales recommendations', () => {
  const f = new SettingsFixture();
  const beforeFetch = globalThis.fetch;
  const path = () => f.path('sales/recommendations');
  async function create(
    fields: object = {},
    actor = 0,
    kind: 'OPEN' | 'WON' = 'OPEN',
  ) {
    const organizationId = f.organizations[actor === 2 ? 1 : 0]!;
    const stage = await f.db.salesStage.findFirstOrThrow({
      where: { organizationId, kind },
    });
    const result = await f.mutate(
      actor,
      f.path('deals', organizationId),
      {
        name: 'Private proposal',
        pipelineId: stage.pipelineId,
        stageId: stage.id,
        amount: '100.00',
        currency: 'USD',
        expectedCloseDate: '2020-01-01',
        ...fields,
      },
      'post',
    );
    expect(result.status).toBe(201);
    return result.body.deal.id as string;
  }
  function configure(
    provider: (init?: RequestInit) => Response | Promise<Response>,
  ) {
    f.config.OPENAI_API_KEY = 'sk-sales-fixture';
    f.config.AI_SALES_MODEL = 'sales-model-fixture';
    f.config.AI_SALES_WORKSPACES = [f.organizations[0]!];
    globalThis.fetch = (input, init) =>
      String(input) === 'https://api.openai.com/v1/responses'
        ? Promise.resolve(provider(init))
        : beforeFetch(input, init);
  }

  beforeAll(() => f.start());
  beforeEach(async () => {
    f.config.AI_SALES_WORKSPACES = [];
    await f.seed();
  });
  afterEach(async () => {
    globalThis.fetch = beforeFetch;
    await f.cleanup();
  });
  afterAll(() => f.close());

  it('reports availability and skips the provider for an empty period', async () => {
    const owner = await f.agent();
    await owner
      .get('/api/v1/' + path() + '/access')
      .expect(200)
      .expect({ available: false });
    expect((await f.mutate(0, path(), filters, 'post')).body.code).toBe(
      'AI_SALES_UNAVAILABLE',
    );
    let calls = 0;
    configure(() => {
      calls++;
      return aiResponse([]);
    });
    await owner
      .get('/api/v1/' + path() + '/access')
      .expect(200)
      .expect({ available: true });
    const result = await f.mutate(0, path(), filters, 'post');
    expect(result.status).toBe(201);
    expect(result.body).toEqual({
      ...filters,
      analyzedDeals: 0,
      recommendations: [],
    });
    expect(calls).toBe(0);
  });

  it('ranks authorized signals without exposing CRM identifiers or creating activities', async () => {
    const id = await create();
    const undated = await create({
      name: 'Second opportunity',
      amount: null,
      expectedCloseDate: null,
    });
    await create({ currency: 'EUR' });
    await create({ expectedCloseDate: '2099-02-01' });
    await create({}, 0, 'WON');
    await create({}, 2);
    const task = await f.mutate(
      0,
      f.path('activities'),
      {
        kind: 'TASK',
        record: { kind: 'deal', id },
        title: 'Internal CRM task title',
        body: '',
        dueDate: '2020-01-01',
      },
      'post',
    );
    expect(task.status).toBe(201);

    let calls = 0;
    configure((init) => {
      calls++;
      const data = JSON.parse(String(init?.body));
      expect(data).toMatchObject({
        model: 'sales-model-fixture',
        store: false,
      });
      expect(JSON.parse(data.input)).toEqual({
        candidates: [
          {
            ref: 1,
            signals:
              calls === 1
                ? ['OVERDUE_TASK', 'PAST_CLOSE_DATE']
                : ['PAST_CLOSE_DATE'],
          },
          { ref: 2, signals: ['MISSING_CLOSE_DATE', 'MISSING_AMOUNT'] },
        ],
      });
      expect(String(init?.body)).not.toContain(id);
      expect(String(init?.body)).not.toContain('Private proposal');
      expect(String(init?.body)).not.toContain('Internal CRM task title');
      return aiResponse([
        { ref: 2, signal: 'MISSING_AMOUNT' },
        { ref: 1, signal: 'PAST_CLOSE_DATE' },
      ]);
    });
    await (
      await f.agent()
    )
      .post('/api/v1/' + path())
      .send(filters)
      .expect(403);
    expect((await f.mutate(2, path(), filters, 'post')).status).toBe(404);
    expect(calls).toBe(0);
    const result = await f.mutate(0, path(), filters, 'post');
    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({
      ...filters,
      analyzedDeals: 2,
      recommendations: [
        { dealId: undated, signal: 'MISSING_AMOUNT' },
        { dealId: id, signal: 'PAST_CLOSE_DATE' },
      ],
    });
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        roleId: f.roles.get('MEMBER')!,
        permission: { key: 'activities.read' },
      },
    });
    expect((await f.mutate(1, path(), filters, 'post')).status).toBe(201);
    expect(calls).toBe(2);
    expect(await f.db.recordActivity.count({ where: { dealId: id } })).toBe(1);
    expect(
      await f.db.recordActivity.count({ where: { dealId: undated } }),
    ).toBe(0);
  });

  it('rejects unsupported model choices and limits generation before calling the model', async () => {
    await create();
    let calls = 0;
    configure(() => {
      calls++;
      return aiResponse([{ ref: 1, signal: 'MISSING_AMOUNT' }]);
    });
    const invalid = await f.mutate(0, path(), filters, 'post');
    expect(invalid.status).toBe(502);
    expect(invalid.body.code).toBe('AI_SALES_GENERATION_FAILED');
    await f.db.auditLog.createMany({
      data: Array.from({ length: 19 }, () => ({
        organizationId: f.organizations[0]!,
        action: 'sales.recommendations_requested',
        resourceType: 'sales',
      })),
    });
    expect((await f.mutate(0, path(), filters, 'post')).status).toBe(429);
    expect(calls).toBe(1);
  });

  it('rejects a recommendation when its deal closes while the provider is running', async () => {
    const id = await create();
    let markStarted!: () => void;
    let finish!: (reply: Response) => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const release = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    configure(() => {
      markStarted();
      return release;
    });
    const pending = f.mutate(0, path(), filters, 'post');
    await Promise.race([
      started,
      pending.then(({ status }) => {
        throw new Error('Expected provider call, got ' + status);
      }),
    ]);
    try {
      const won = await f.db.salesStage.findFirstOrThrow({
        where: { organizationId: f.organizations[0]!, kind: 'WON' },
      });
      const result = await f.mutate(0, f.path('deals/' + id + '/move'), {
        pipelineId: won.pipelineId,
        stageId: won.id,
        revision: 0,
      });
      expect(result.status).toBe(200);
    } finally {
      finish(aiResponse([{ ref: 1, signal: 'PAST_CLOSE_DATE' }]));
    }
    const stale = await pending;
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('CRM_RECORD_CONFLICT');
  });
});
