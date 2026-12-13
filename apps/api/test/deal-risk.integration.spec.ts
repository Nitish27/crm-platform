import { SettingsFixture } from './settings-fixture.js';

const aiResponse = (signals: unknown) =>
  Response.json({
    status: 'completed',
    output: [
      {
        type: 'message',
        role: 'assistant',
        content: [{ type: 'output_text', text: JSON.stringify({ signals }) }],
      },
    ],
  });

describe('Deal risk analysis', () => {
  const f = new SettingsFixture();
  const realFetch = globalThis.fetch;
  const path = (id: string) => f.path(`deals/${id}/risk`);
  const prioritize = (id: string, revision = 0) =>
    f.mutate(0, path(id), { revision }, 'post');
  async function create(
    fields: {
      name?: string;
      expectedCloseDate?: Date;
      amount?: string;
      ownerMembershipId?: string;
      updatedAt?: Date;
    } = {},
    kind: 'OPEN' | 'WON' = 'OPEN',
    workspace = 0,
  ) {
    const organizationId = f.organizations[workspace]!;
    const stage = await f.db.salesStage.findFirstOrThrow({
      where: { organizationId, kind },
    });
    return f.db.deal.create({
      data: {
        organizationId,
        pipelineId: stage.pipelineId,
        stageId: stage.id,
        name: 'Private renewal',
        ...fields,
      },
    });
  }
  const owned = () => ({
    amount: '100.00',
    ownerMembershipId: f.memberships[0]!,
  });
  async function addTask(id: string) {
    const created = await f.mutate(
      0,
      f.path('activities'),
      {
        kind: 'TASK',
        record: { kind: 'deal', id },
        title: 'Private follow-up',
        body: '',
        dueDate: '2000-01-01',
      },
      'post',
    );
    expect(created.status).toBe(201);
    return created.body.activity.id as string;
  }
  function enable(
    provider: (init?: RequestInit) => Response | Promise<Response>,
  ) {
    f.config.OPENAI_API_KEY = 'sk-deal-risk-fixture';
    f.config.AI_DEAL_RISK_MODEL = 'deal-risk-model-fixture';
    f.config.AI_DEAL_RISK_WORKSPACES = [f.organizations[0]!];
    globalThis.fetch = (input, init) =>
      String(input) === 'https://api.openai.com/v1/responses'
        ? Promise.resolve(provider(init))
        : realFetch(input, init);
  }

  beforeAll(() => f.start());
  beforeEach(async () => {
    f.config.AI_DEAL_RISK_WORKSPACES = [];
    await f.seed();
  });
  afterEach(async () => {
    globalThis.fetch = realFetch;
    await f.cleanup();
  });
  afterAll(() => f.close());

  it('assesses an open deal in the workspace without an AI provider', async () => {
    const deal = await create();
    const actor = await f.agent();
    const response = await actor.get('/api/v1/' + path(deal.id)).expect(200);
    expect(response.body).toMatchObject({
      assessment: {
        level: 'MEDIUM',
        signals: ['MISSING_CLOSE_DATE', 'MISSING_AMOUNT', 'UNASSIGNED'],
      },
      canPrioritize: false,
    });
    expect((await prioritize(deal.id)).body.code).toBe(
      'AI_DEAL_RISK_UNAVAILABLE',
    );
  });

  it('uses only current readable deal evidence and omits assessments for closed deals', async () => {
    const current = await create({
      ...owned(),
      expectedCloseDate: new Date('2000-01-01'),
    });
    const low = await create({
      ...owned(),
      expectedCloseDate: new Date('2099-12-31'),
    });
    const closed = await create({}, 'WON');
    const foreign = await create({}, 'OPEN', 1);
    const task = await addTask(current.id);
    const actor = await f.agent(1);
    const read = (id: string) => actor.get('/api/v1/' + path(id));
    const high = await read(current.id).expect(200);
    expect(high.body.assessment).toMatchObject({
      level: 'HIGH',
      includesTasks: true,
      signals: ['PAST_CLOSE_DATE', 'OVERDUE_TASK'],
    });
    expect((await read(low.id).expect(200)).body.assessment).toMatchObject({
      level: 'LOW',
      signals: [],
    });
    await read(closed.id)
      .expect(200)
      .expect({ assessment: null, canPrioritize: false });
    await read(foreign.id).expect(404);
    const roleId = f.roles.get('MEMBER')!;
    await f.db.rolePermission.deleteMany({
      where: { roleId, permission: { key: 'activities.read' } },
    });
    expect((await read(current.id).expect(200)).body.assessment).toMatchObject({
      level: 'MEDIUM',
      includesTasks: false,
      signals: ['PAST_CLOSE_DATE'],
    });
    const owner = await f.agent();
    await f.db.recordActivity.update({
      where: { id: task },
      data: { completedAt: new Date() },
    });
    expect(
      (await owner.get('/api/v1/' + path(current.id)).expect(200)).body
        .assessment,
    ).toMatchObject({
      level: 'MEDIUM',
      includesTasks: true,
      signals: ['PAST_CLOSE_DATE'],
    });
    await f.db.rolePermission.deleteMany({
      where: { roleId, permission: { key: 'pipelines.read' } },
    });
    await read(current.id).expect(403);
  });

  it('lets AI reorder supported factors while preserving the risk level and source data', async () => {
    const deal = await create({
      ...owned(),
      expectedCloseDate: new Date('2000-01-01'),
      updatedAt: new Date('2000-01-01'),
    });
    const question = ['PAST_CLOSE_DATE', 'STALE'];
    const ranked = ['STALE', 'PAST_CLOSE_DATE'];
    let calls = 0;
    enable((init) => {
      calls++;
      const request = JSON.parse(String(init?.body));
      expect(request).toMatchObject({
        model: 'deal-risk-model-fixture',
        store: false,
      });
      expect(JSON.parse(request.input)).toEqual({ signals: question });
      expect(String(init?.body)).not.toContain(deal.id);
      expect(String(init?.body)).not.toContain(deal.name);
      return aiResponse(ranked);
    });
    const actor = await f.agent();
    const current = await actor.get('/api/v1/' + path(deal.id)).expect(200);
    expect(current.body).toMatchObject({
      canPrioritize: true,
      assessment: { level: 'HIGH', signals: question },
    });
    await actor
      .post('/api/v1/' + path(deal.id))
      .send({ revision: 0 })
      .expect(403);
    expect((await prioritize(deal.id, 5)).status).toBe(409);
    expect(calls).toBe(0);
    const result = await prioritize(deal.id);
    expect(result.status).toBe(201);
    expect(result.body.assessment).toEqual({
      ...current.body.assessment,
      signals: ranked,
    });
    expect(await f.db.deal.findUnique({ where: { id: deal.id } })).toEqual(
      deal,
    );
    expect(
      await f.db.auditLog.count({
        where: {
          resourceId: deal.id,
          action: 'deal.risk_prioritization_requested',
        },
      }),
    ).toBe(1);
    expect(calls).toBe(1);
  });

  it('rejects invented and repeated factors and enforces the generation budget', async () => {
    const deal = await create();
    const choices = [
      ['MISSING_CLOSE_DATE', 'MISSING_AMOUNT', 'STALE'],
      ['MISSING_CLOSE_DATE', 'MISSING_AMOUNT', 'MISSING_AMOUNT'],
    ];
    let calls = 0;
    enable(() => aiResponse(choices[calls++]));
    const low = await create({
      ...owned(),
      expectedCloseDate: new Date('2099-12-31'),
    });
    expect((await prioritize(low.id)).status).toBe(409);
    for (const [index] of choices.entries()) {
      const result = await prioritize(deal.id);
      expect(result.status).toBe(502);
      expect(result.body.code).toBe('AI_DEAL_RISK_GENERATION_FAILED');
      expect(calls).toBe(index + 1);
    }
    await f.db.auditLog.createMany({
      data: Array.from({ length: 18 }, () => ({
        organizationId: f.organizations[0]!,
        action: 'deal.risk_prioritization_requested',
        resourceType: 'deal',
      })),
    });
    expect((await prioritize(deal.id)).status).toBe(429);
    expect(calls).toBe(2);
  });

  it('rejects AI results when an overdue task is completed while generation is running', async () => {
    const deal = await create({
      ...owned(),
      expectedCloseDate: new Date('2000-01-01'),
    });
    const task = await addTask(deal.id);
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
    const pending = prioritize(deal.id);
    await Promise.race([
      started,
      pending.then(({ status }) => {
        throw new Error('Expected provider call, got ' + status);
      }),
    ]);
    try {
      const completed = await f.mutate(0, f.path(`activities/${task}`), {
        kind: 'TASK',
        revision: 0,
        completed: true,
      });
      expect(completed.status).toBe(200);
    } finally {
      finish(aiResponse(['OVERDUE_TASK', 'PAST_CLOSE_DATE']));
    }
    expect((await pending).status).toBe(409);
  });
});
