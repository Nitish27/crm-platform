import type { NaturalSearchFilters } from '@crm/contracts';
import { SettingsFixture } from './settings-fixture.js';

const deals = 'My open deals closing in December 2026';
const filters = (
  overrides: Partial<NaturalSearchFilters> = {},
): NaturalSearchFilters => ({
  kind: 'all',
  keywords: null,
  owner: null,
  leadStatus: null,
  dealStatus: null,
  closeFrom: null,
  closeThrough: null,
  sort: 'name',
  ...overrides,
});
const modelResult = (plan: object) =>
  Response.json({
    status: 'completed',
    output: [
      {
        type: 'message',
        role: 'assistant',
        content: [{ type: 'output_text', text: JSON.stringify(plan) }],
      },
    ],
  });

describe('Natural language CRM search', () => {
  const f = new SettingsFixture();
  const realFetch = globalThis.fetch;
  const path = () => f.path('directory/natural-search');
  const search = (query: string, actor = 0) =>
    f.mutate(actor, path(), { query }, 'post');
  function enable(
    provider: (init?: RequestInit) => Response | Promise<Response>,
  ) {
    f.config.OPENAI_API_KEY = 'sk-search-fixture';
    f.config.AI_SEARCH_MODEL = 'search-model-fixture';
    f.config.AI_SEARCH_WORKSPACES = [f.organizations[0]!];
    globalThis.fetch = (input, init) =>
      String(input) === 'https://api.openai.com/v1/responses'
        ? Promise.resolve(provider(init))
        : realFetch(input, init);
  }
  async function deal(
    name: string,
    day: string,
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
        name,
        pipelineId: stage.pipelineId,
        stageId: stage.id,
        amount: '100.00',
        currency: 'USD',
        expectedCloseDate: day,
      },
      'post',
    );
    expect(result.status).toBe(201);
    return result.body.deal.id as string;
  }

  beforeAll(() => f.start());
  beforeEach(async () => {
    f.config.AI_SEARCH_WORKSPACES = [];
    await f.seed();
  });
  afterEach(async () => {
    globalThis.fetch = realFetch;
    await f.cleanup();
  });
  afterAll(() => f.close());

  it('reports availability and rejects searches in a workspace without opt-in', async () => {
    const owner = await f.agent();
    await owner
      .get('/api/v1/' + path() + '/access')
      .expect(200)
      .expect({ available: false });
    const result = await f.mutate(
      0,
      path(),
      { query: 'Show my leads' },
      'post',
    );
    expect(result.status).toBe(503);
    expect(result.body.code).toBe('AI_SEARCH_UNAVAILABLE');
  });

  it('projects only matching records and sends no stored data or workspace identifiers to the provider', async () => {
    const first = await deal('Private December opportunity', '2026-12-01');
    const last = await deal('Z renewal', '2026-12-31');
    await deal('Early opportunity', '2026-11-30');
    await deal('Later opportunity', '2027-01-01');
    await deal('Won in December', '2026-12-05', 0, 'WON');
    await deal('Assigned to colleague', '2026-12-05', 1);
    await deal('Private foreign workspace record', '2026-12-05', 2);
    const plan = filters({
      kind: 'deal',
      owner: 'mine',
      dealStatus: 'OPEN',
      closeFrom: '2026-12-01',
      closeThrough: '2026-12-31',
    });
    let calls = 0;
    enable((init) => {
      calls++;
      const request = JSON.parse(String(init?.body));
      expect(request).toMatchObject({
        model: 'search-model-fixture',
        store: false,
        text: { format: { name: 'crm_search_filters', strict: true } },
      });
      expect(JSON.parse(request.input)).toEqual({
        query: deals,
        allowedKinds: ['lead', 'contact', 'company', 'deal'],
        today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      });
      expect(String(init?.body)).not.toContain(first);
      expect(String(init?.body)).not.toContain('Private December opportunity');
      expect(String(init?.body)).not.toContain(f.organizations[0]);
      return modelResult({ ...plan, intent: 'search' });
    });
    const owner = await f.agent();
    await owner
      .get('/api/v1/' + path() + '/access')
      .expect(200)
      .expect({ available: true });
    await owner
      .post('/api/v1/' + path())
      .send({ query: deals })
      .expect(403);
    expect((await search(deals, 2)).status).toBe(404);
    expect((await search('x'.repeat(301))).status).toBe(400);
    expect(calls).toBe(0);
    const response = await search(deals);
    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      filters: plan,
      hasMore: false,
      records: [
        {
          id: first,
          kind: 'deal',
          name: 'Private December opportunity',
          summary: 'USD 100.00',
        },
        { id: last, kind: 'deal', name: 'Z renewal', summary: 'USD 100.00' },
      ],
    });
    expect(calls).toBe(1);
    const audit = await f.db.auditLog.findFirstOrThrow({
      where: {
        organizationId: f.organizations[0]!,
        action: 'directory.natural_search_requested',
      },
    });
    expect(JSON.stringify(audit)).not.toContain(deals);
    expect(JSON.stringify(audit)).not.toContain(first);
  });

  it('applies literal keywords and bounds matches per readable type', async () => {
    for (const firstName of ['A_1', 'A_2', 'A_3', 'A_4', 'A_5', 'A_6', 'ABC']) {
      const result = await f.mutate(
        0,
        f.path('contacts'),
        { firstName, email: `${firstName.toLowerCase()}@example.test` },
        'post',
      );
      expect(result.status).toBe(201);
    }
    const competingDeal = await deal('A_ deal', '2026-12-10');
    await f.db.rolePermission.deleteMany({
      where: {
        roleId: f.roles.get('MEMBER')!,
        permission: { key: 'pipelines.read' },
      },
    });
    enable((init) => {
      const { input } = JSON.parse(String(init?.body));
      expect(JSON.parse(input).allowedKinds).not.toContain('deal');
      return modelResult({ ...filters({ keywords: 'A_' }), intent: 'search' });
    });
    const result = await search('Find CRM records with A_', 1);
    expect(result.status).toBe(201);
    expect(result.body.hasMore).toBe(true);
    expect(
      result.body.records.map((row: { name: string }) => row.name),
    ).toEqual(['A_1', 'A_2', 'A_3', 'A_4', 'A_5']);
    expect(JSON.stringify(result.body)).not.toContain(competingDeal);
  });

  it('finds unassigned qualified leads in creation order', async () => {
    const organizationId = f.organizations[0]!;
    for (const lead of [
      {
        firstName: 'Earlier',
        status: 'QUALIFIED',
        createdAt: new Date('2026-01-01'),
      },
      {
        firstName: 'Later',
        status: 'QUALIFIED',
        createdAt: new Date('2026-02-01'),
      },
      {
        firstName: 'New lead',
        status: 'NEW',
        createdAt: new Date('2026-03-01'),
      },
      {
        firstName: 'Assigned lead',
        status: 'QUALIFIED',
        ownerMembershipId: f.memberships[1]!,
        createdAt: new Date('2026-04-01'),
      },
    ] as const) {
      await f.db.lead.create({ data: { organizationId, ...lead } });
    }
    const plan = filters({
      kind: 'lead',
      owner: 'unassigned',
      leadStatus: 'QUALIFIED',
      sort: 'newest',
    });
    enable(() => modelResult({ ...plan, intent: 'search' }));
    const result = await search('Show the newest unassigned qualified leads');
    expect(result.status).toBe(201);
    expect(result.body.filters).toEqual(plan);
    expect(
      result.body.records.map((row: { name: string }) => row.name),
    ).toEqual(['Later', 'Earlier']);
  });

  it('rejects unsupported instructions, invalid plans, and requests over the workspace budget', async () => {
    const plans = [
      { ...filters(), intent: 'unsupported' },
      {
        ...filters({ kind: 'lead', closeFrom: '2026-12-01' }),
        intent: 'search',
      },
      {
        ...filters({ kind: 'contact', keywords: 'Invented name' }),
        intent: 'search',
      },
      { ...filters(), intent: 'search', organizationId: f.organizations[1] },
    ];
    let calls = 0;
    enable(() => modelResult(plans[calls++]!));
    const unsupported = await search('Send email to every contact');
    expect(unsupported.status).toBe(422);
    expect(unsupported.body.code).toBe('AI_SEARCH_UNSUPPORTED');
    for (const query of [
      'Leads closing in December',
      'Contacts named Morgan',
      'All records',
    ]) {
      const result = await search(query);
      expect(result.status).toBe(502);
      expect(result.body.code).toBe('AI_SEARCH_GENERATION_FAILED');
    }
    await f.db.auditLog.createMany({
      data: Array.from({ length: 16 }, () => ({
        organizationId: f.organizations[0]!,
        action: 'directory.natural_search_requested',
        resourceType: 'directory',
      })),
    });
    expect((await search('Show my leads')).status).toBe(429);
    expect(calls).toBe(4);
  });

  it('rechecks record grants after the provider returns', async () => {
    await deal('Private opportunity', '2026-12-20');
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
    const pending = search('Show open deals', 1);
    await Promise.race([
      started,
      pending.then(({ status }) => {
        throw new Error('Expected provider call, got ' + status);
      }),
    ]);
    try {
      await f.db.rolePermission.deleteMany({
        where: {
          roleId: f.roles.get('MEMBER')!,
          permission: { key: 'deals.read' },
        },
      });
    } finally {
      finish(
        modelResult({
          ...filters({ kind: 'deal', dealStatus: 'OPEN' }),
          intent: 'search',
        }),
      );
    }
    expect((await pending).status).toBe(403);
  });
});
