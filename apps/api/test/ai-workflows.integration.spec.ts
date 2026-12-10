import { SettingsFixture } from './settings-fixture.js';

const prompt =
  'When a lead qualifies, assign it to me and create a call task due tomorrow.';
const plan = {
  name: 'Call newly qualified leads',
  trigger: 'LEAD_STATUS_CHANGED',
  leadStatus: 'QUALIFIED',
  dealStage: null,
  delayMinutes: 0,
  actions: [
    { kind: 'ASSIGN_TO_ME', title: null, dueInDays: null },
    { kind: 'CREATE_TASK', title: 'Call this lead', dueInDays: 1 },
  ],
};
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

describe('Intelligent workflow automation', () => {
  const f = new SettingsFixture();
  const realFetch = globalThis.fetch;
  const path = () => f.path('workflows/generate');
  const generate = (query = prompt, actor = 0) =>
    f.mutate(actor, path(), { query }, 'post');
  function enable(
    provider: (init?: RequestInit) => Response | Promise<Response>,
  ) {
    f.config.OPENAI_API_KEY = 'sk-workflow-fixture';
    f.config.AI_WORKFLOW_MODEL = 'draft-model-fixture';
    f.config.AI_WORKFLOW_WORKSPACES = [f.organizations[0]!];
    globalThis.fetch = (input, init) =>
      String(input) === 'https://api.openai.com/v1/responses'
        ? Promise.resolve(provider(init))
        : realFetch(input, init);
  }

  beforeAll(() => f.start());
  beforeEach(async () => {
    f.config.AI_WORKFLOW_WORKSPACES = [];
    await f.seed();
  });
  afterEach(async () => {
    globalThis.fetch = realFetch;
    await f.cleanup();
  });
  afterAll(() => f.close());

  it('keeps AI drafting disabled until the workspace opts in', async () => {
    const owner = await f.agent();
    await owner
      .get('/api/v1/' + path() + '/access')
      .expect(200)
      .expect({ available: false });
    const response = await f.mutate(
      0,
      path(),
      { query: 'Create a follow-up task when a lead qualifies.' },
      'post',
    );
    expect(response.status).toBe(503);
    expect(response.body.code).toBe('AI_WORKFLOW_UNAVAILABLE');
  });

  it('returns a scoped draft with approval selected and saves it only through the paused workflow path', async () => {
    const organizationId = f.organizations[0]!;
    const membershipId = f.memberships[0]!;
    let calls = 0;
    enable((init) => {
      calls++;
      const request = JSON.parse(String(init?.body));
      expect(request).toMatchObject({
        model: 'draft-model-fixture',
        store: false,
        text: { format: { name: 'workflow_draft', strict: true } },
      });
      expect(JSON.parse(request.input)).toEqual({
        query: prompt,
        allowedTriggers: ['LEAD_CREATED', 'LEAD_STATUS_CHANGED', 'DEAL_MOVED'],
        allowedActions: ['CREATE_TASK', 'ASSIGN_TO_ME'],
      });
      expect(String(init?.body)).not.toContain(organizationId);
      expect(String(init?.body)).not.toContain(membershipId);
      return modelResult(plan);
    });
    const owner = await f.agent();
    await owner
      .get('/api/v1/' + path() + '/access')
      .expect(200)
      .expect({ available: true });
    await owner
      .post('/api/v1/' + path())
      .send({ query: prompt })
      .expect(403);
    expect((await generate(prompt, 1)).status).toBe(403);
    expect((await generate(prompt, 2)).status).toBe(404);
    expect((await generate('x'.repeat(501))).status).toBe(400);
    expect(calls).toBe(0);
    const generated = await generate();
    expect(generated.status).toBe(201);
    expect(generated.body).toEqual({
      draft: {
        name: plan.name,
        definition: {
          trigger: { kind: 'LEAD_STATUS_CHANGED', status: 'QUALIFIED' },
          actions: [
            { kind: 'ASSIGN_LEAD', membershipId },
            { kind: 'CREATE_TASK', title: 'Call this lead', dueInDays: 1 },
          ],
          delayMinutes: 0,
          requireApproval: true,
        },
      },
    });
    expect(await f.db.workflow.count({ where: { organizationId } })).toBe(0);
    const audit = await f.db.auditLog.findFirstOrThrow({
      where: { organizationId, action: 'workflow.draft_requested' },
    });
    expect(JSON.stringify(audit)).not.toContain(prompt);
    const saved = await f.mutate(
      0,
      f.path('workflows'),
      generated.body.draft,
      'post',
    );
    expect(saved.status).toBe(201);
    expect(saved.body.workflow).toMatchObject({
      enabled: false,
      definition: { requireApproval: true },
    });
    expect(await f.db.workflowRun.count({ where: { organizationId } })).toBe(0);
    expect(calls).toBe(1);
  });

  it('can draft a deal outcome condition and preserves the requested delay', async () => {
    enable(() =>
      modelResult({
        ...plan,
        name: 'Review lost deals',
        trigger: 'DEAL_MOVED',
        dealStage: 'LOST',
        leadStatus: null,
        delayMinutes: 120,
        actions: [
          { kind: 'CREATE_TASK', title: 'Review loss reason', dueInDays: 2 },
        ],
      }),
    );
    const generated = await generate(
      'Two hours after a deal is lost, create a task to review the loss reason, due in two days.',
    );
    expect(generated.status).toBe(201);
    expect(generated.body.draft.definition).toEqual({
      trigger: { kind: 'DEAL_MOVED', stageKind: 'LOST' },
      delayMinutes: 120,
      requireApproval: true,
      actions: [
        { kind: 'CREATE_TASK', title: 'Review loss reason', dueInDays: 2 },
      ],
    });
  });

  it('rejects unsupported and invalid plans and limits generation attempts', async () => {
    const replies = [
      { ...plan, name: null, trigger: null, leadStatus: null, actions: [] },
      { ...plan, actions: [{ kind: 'SEND_WEBHOOK', targetKey: 'external' }] },
      {
        ...plan,
        actions: [{ ...plan.actions[0], membershipId: f.memberships[1] }],
      },
      { ...plan, trigger: 'DEAL_MOVED', leadStatus: null },
      { ...plan, delayMinutes: 10081 },
    ];
    let calls = 0;
    enable(() => modelResult(replies[calls++]!));
    const unsupported = await generate(
      'Send a weekly webhook to another service.',
    );
    expect(unsupported.status).toBe(422);
    expect(unsupported.body.code).toBe('AI_WORKFLOW_UNSUPPORTED');
    for (const query of [
      'Create an external action',
      'Assign to another member',
      'Assign a deal to me',
      'Delay eight days',
    ]) {
      const result = await generate(query);
      expect(result.status).toBe(502);
      expect(result.body.code).toBe('AI_WORKFLOW_GENERATION_FAILED');
    }
    await f.db.auditLog.createMany({
      data: Array.from({ length: 15 }, () => ({
        organizationId: f.organizations[0]!,
        action: 'workflow.draft_requested',
        resourceType: 'workflow',
      })),
    });
    expect((await generate()).status).toBe(429);
    expect(calls).toBe(5);
  });

  it('limits the model to current grants and rechecks the grants before returning a draft', async () => {
    const roleId = f.roles.get('OWNER')!;
    await f.db.rolePermission.deleteMany({
      where: { roleId, permission: { key: 'pipelines.read' } },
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
      expect(JSON.parse(request.input).allowedTriggers).not.toContain(
        'DEAL_MOVED',
      );
      expect(request.text.format.schema.properties.trigger.enum).not.toContain(
        'DEAL_MOVED',
      );
      markStarted();
      return release;
    });
    const pending = generate();
    await Promise.race([
      started,
      pending.then(({ status }) => {
        throw new Error('Expected provider call, got ' + status);
      }),
    ]);
    try {
      await f.db.rolePermission.deleteMany({
        where: { roleId, permission: { key: 'activities.write' } },
      });
    } finally {
      finish(modelResult(plan));
    }
    expect((await pending).status).toBe(403);
  });
});
