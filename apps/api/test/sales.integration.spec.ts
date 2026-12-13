import { SettingsFixture } from './settings-fixture.js';

describe('workspace sales intelligence', () => {
  const f = new SettingsFixture();
  const month = '2027-01';
  const currency = 'USD';
  const query = { month, currency };
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  async function createDeal(
    kind: 'OPEN' | 'WON' | 'LOST',
    fields: {
      amount: string | null;
      currency?: string;
      expectedCloseDate?: string;
    },
    index = 0,
  ) {
    const organization = f.organizations[index === 2 ? 1 : 0]!;
    const stage = await f.db.salesStage.findFirstOrThrow({
      where: { organizationId: organization, kind },
      orderBy: { position: 'asc' },
    });
    const response = await f.mutate(
      index,
      f.path('deals', organization),
      {
        name: `${kind} test deal`,
        pipelineId: stage.pipelineId,
        stageId: stage.id,
        ...fields,
      },
      'post',
    );
    expect(response.status).toBe(201);
    return response.body.deal as { id: string; closedAt: string | null };
  }

  it('reports actual closed deals and expected open deals by month and currency', async () => {
    const won = await createDeal('WON', {
      amount: '900.01',
      expectedCloseDate: '2027-02-01',
    });
    const lost = await createDeal('LOST', { amount: '80.00' });
    const legacy = await createDeal('WON', {
      amount: '100',
      expectedCloseDate: '2027-01-02',
    });
    expect(won.closedAt).toEqual(expect.any(String));
    await f.db.deal.updateMany({
      where: { id: { in: [won.id, lost.id] } },
      data: { closedAt: new Date('2027-01-01T00:00:00.000Z') },
    });
    await f.db.deal.update({
      where: { id: legacy.id },
      data: { closedAt: null },
    });
    await createDeal('OPEN', {
      amount: '1000.15',
      expectedCloseDate: '2027-01-31',
    });
    await createDeal('OPEN', { amount: null, expectedCloseDate: '2027-01-07' });
    await createDeal('OPEN', {
      amount: '750',
      expectedCloseDate: '2027-02-01',
    });
    await createDeal('OPEN', {
      amount: '600',
      expectedCloseDate: '2027-01-08',
      currency: 'EUR',
    });
    await createDeal(
      'OPEN',
      { amount: '900', expectedCloseDate: '2027-01-08' },
      2,
    );

    const agent = await f.agent();
    await agent
      .get('/api/v1/' + f.path('sales/report'))
      .query(query)
      .expect(200)
      .expect(({ headers, body }) => {
        expect(headers['cache-control']).toContain('no-store');
        expect(body).toMatchObject({
          ...query,
          wonAmount: '900.01',
          wonCount: 1,
          lostCount: 1,
          winRate: 50,
          openAmount: '1000.15',
          forecastAmount: '100.02',
          openCount: 2,
          openWithoutAmount: 1,
          undatedClosedCount: 1,
          target: null,
        });
        expect(body.stages).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              kind: 'OPEN',
              probability: 10,
              count: 2,
              amount: '1000.15',
            }),
            expect.objectContaining({
              kind: 'WON',
              count: 1,
              amount: '900.01',
            }),
            expect.objectContaining({
              kind: 'LOST',
              count: 1,
              amount: '80.00',
            }),
          ]),
        );
      });
    await agent
      .get('/api/v1/' + f.path('sales/report'))
      .query({ month: '2027-13', currency })
      .expect(400);
  });

  it('records outcomes on stage changes, preserves dates on edits, and clears on reopening', async () => {
    const record = await createDeal('OPEN', { amount: '50' });
    expect(record.closedAt).toBeNull();
    const path = f.path('deals/' + record.id);
    const [open, won, lost] = await Promise.all(
      (['OPEN', 'WON', 'LOST'] as const).map((kind) =>
        f.db.salesStage.findFirstOrThrow({
          where: { organizationId: f.organizations[0]!, kind },
        }),
      ),
    );
    const move = (stage: NonNullable<typeof won>, revision: number) =>
      f.mutate(0, path + '/move', {
        pipelineId: stage.pipelineId,
        stageId: stage.id,
        revision,
      });
    const closed = await move(won!, 0);
    expect(closed.status).toBe(200);
    expect(closed.body.deal.closedAt).toEqual(expect.any(String));
    await f.db.deal.update({
      where: { id: record.id },
      data: { closedAt: new Date('2027-01-01T00:00:00.000Z') },
    });
    const edited = await f.mutate(0, path, { revision: 1, name: 'Renamed' });
    expect(edited.body.deal.closedAt).toBe('2027-01-01T00:00:00.000Z');
    const changed = await move(lost!, 2);
    expect(changed.body.deal.closedAt).toEqual(expect.any(String));
    expect(changed.body.deal.closedAt).not.toBe(edited.body.deal.closedAt);
    expect((await move(open!, 3)).body.deal.closedAt).toBeNull();
  });

  it('keeps the actual close date unknown for closed CSV imports', async () => {
    const stage = await f.db.salesStage.findFirstOrThrow({
      where: { organizationId: f.organizations[0]!, kind: 'WON' },
    });
    const imported = await f.mutate(
      0,
      f.path('directory/import'),
      {
        kind: 'deal',
        preview: false,
        csv: [
          'name,amount,currency,expectedCloseDate,pipelineId,stageId',
          `Imported sale,300.25,${currency},${month}-12,${stage.pipelineId},${stage.id}`,
        ].join('\n'),
      },
      'post',
    );
    expect(imported.status).toBe(200);
    expect(imported.body.imported).toBe(1);
    const agent = await f.agent();
    await agent
      .get('/api/v1/' + f.path('sales/report'))
      .query(query)
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          wonAmount: '0.00',
          wonCount: 0,
          winRate: null,
          undatedClosedCount: 1,
        }),
      );
  });

  it('serializes target edits and audits changes with current permissions and CSRF', async () => {
    const path = f.path('sales/target');
    const input = { ...query, amount: '1000.00', revision: null };
    const owner = await f.agent();
    expect((await f.mutate(1, path, input, 'put')).status).toBe(403);
    await owner
      .put('/api/v1/' + path)
      .set('Origin', f.config.WEB_ORIGIN)
      .send(input)
      .expect(403);
    const edits = await Promise.all(
      [1000, 750].map((amount) =>
        f.mutate(0, path, { ...input, amount: String(amount) }, 'put'),
      ),
    );
    expect(edits.map(({ status }) => status).sort()).toEqual([200, 409]);
    const saved = edits.find(({ status }) => status === 200)!.body.target;
    expect(saved.revision).toBe(0);
    const updated = await f.mutate(
      0,
      path,
      { ...input, amount: '1200', revision: 0 },
      'put',
    );
    expect(updated.body.target).toMatchObject({
      amount: '1200.00',
      revision: 1,
    });
    await owner
      .get('/api/v1/' + f.path('sales/report'))
      .query(query)
      .expect(200)
      .expect(({ body }) => expect(body.target).toEqual(updated.body.target));
    expect(
      await f.db.auditLog.count({
        where: {
          organizationId: f.organizations[0]!,
          action: 'sales.target_saved',
        },
      }),
    ).toBe(2);
    const outsider = await f.agent(2);
    await outsider
      .get('/api/v1/' + f.path('sales/report'))
      .query(query)
      .expect(404);
    expect((await f.mutate(2, path, input, 'put')).status).toBe(404);
    const member = await f.agent(1);
    const report = '/api/v1/' + f.path('sales/report');
    await member.get(report).query(query).expect(200);
    const permission = await f.db.permission.findUniqueOrThrow({
      where: { key: 'deals.read' },
    });
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        roleId: f.roles.get('MEMBER')!,
        permissionId: permission.id,
      },
    });
    await member.get(report).query(query).expect(403);
  });
});
