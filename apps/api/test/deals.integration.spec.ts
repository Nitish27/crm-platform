import { SettingsFixture } from './settings-fixture.js';

describe('workspace deals and pipelines', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  type Stage = {
    id: string;
    name: string;
    kind: 'OPEN' | 'WON' | 'LOST';
    probability: number;
  };
  async function pipeline(index = 0) {
    const orgId = f.organizations[index === 2 ? 1 : 0]!;
    const agent = await f.agent(index);
    const result = await agent
      .get('/api/v1/' + f.path('pipelines', orgId))
      .expect(200);
    const { id, name, revision, stages } = result.body.pipelines[0] as {
      id: string;
      name: string;
      revision: number;
      stages: Stage[];
    };
    return {
      id,
      name,
      revision,
      stages: stages.map(({ id, name, kind, probability }) => ({
        id,
        name,
        kind,
        probability,
      })),
    };
  }
  async function deal() {
    const pipe = await pipeline();
    const result = await f.mutate(
      0,
      f.path('deals'),
      {
        name: 'Renewal',
        pipelineId: pipe.id,
        stageId: pipe.stages[0]!.id,
        amount: '1485.70',
        currency: 'INR',
        expectedCloseDate: '2027-01-12',
      },
      'post',
    );
    expect(result.status).toBe(201);
    return { pipe, deal: result.body.deal as { id: string; revision: number } };
  }

  it('lists and filters live stage cards and allows one concurrent move from a revision', async () => {
    const record = await deal();
    const { pipe } = record;
    const path = f.path('deals/' + record.deal.id);
    const agent = await f.agent();
    const list = await agent
      .get('/api/v1/' + f.path('deals'))
      .query({
        pipelineId: pipe.id,
        stageId: pipe.stages[0]!.id,
        owner: 'mine',
        q: 'renewal',
      })
      .expect(200);
    expect(list.body.deals[0]).toMatchObject({
      amount: '1485.70',
      currency: 'INR',
      expectedCloseDate: '2027-01-12',
      owner: { id: f.memberships[0] },
    });
    const moves = await Promise.all(
      [pipe.stages[1]!, pipe.stages[2]!].map((stage) =>
        f.mutate(0, path + '/move', {
          revision: 0,
          pipelineId: pipe.id,
          stageId: stage.id,
        }),
      ),
    );
    expect(moves.map((move) => move.status).sort()).toEqual([200, 409]);
    const changed = moves.find((move) => move.status === 200)!.body.deal;
    expect(changed.revision).toBe(1);
    await agent
      .get('/api/v1/' + f.path('deals'))
      .query({ pipelineId: pipe.id, stageId: pipe.stages[0]!.id })
      .expect(200)
      .expect(({ body }) => expect(body.total).toBe(0));
    expect(
      await f.db.auditLog.count({
        where: { organizationId: f.organizations[0]!, action: 'deal.moved' },
      }),
    ).toBe(1);
  });

  it('keeps pipeline edits atomic and protects occupied stages and pipeline deletion', async () => {
    const { pipe } = await deal();
    const path = f.path('pipelines/' + pipe.id);
    expect((await f.mutate(0, path, { revision: 0 }, 'delete')).status).toBe(
      409,
    );
    expect(
      (
        await f.mutate(0, path, {
          name: 'Sales',
          revision: 0,
          stages: pipe.stages.slice(1),
        })
      ).status,
    ).toBe(409);
    const stages = pipe.stages.map((stage, index) =>
      index === 0 ? { ...stage, name: 'Intake' } : stage,
    );
    const reordered = [stages[1]!, stages[0]!, ...stages.slice(2)];
    expect(
      (
        await f.mutate(1, path, {
          name: 'Sales',
          revision: 0,
          stages: reordered,
        })
      ).status,
    ).toBe(403);
    const saved = await f.mutate(0, path, {
      name: 'Sales',
      revision: 0,
      stages: reordered,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.pipeline.stages[1]).toMatchObject({
      id: pipe.stages[0]!.id,
      name: 'Intake',
    });
    expect(
      (await f.mutate(0, path, { name: 'Stale', revision: 0, stages })).status,
    ).toBe(409);
  });

  it('checks compound workspace, stage, link and owner boundaries', async () => {
    const { deal: record, pipe } = await deal();
    const foreign = await pipeline(2);
    const path = f.path('deals/' + record.id);
    expect(
      (
        await f.mutate(0, path + '/move', {
          revision: 0,
          pipelineId: pipe.id,
          stageId: foreign.stages[0]!.id,
        })
      ).status,
    ).toBe(404);
    const foreignContact = await f.mutate(
      2,
      f.path('contacts', f.organizations[1]!),
      { firstName: 'Taylor' },
      'post',
    );
    expect(
      (
        await f.mutate(0, path, {
          revision: 0,
          contactId: foreignContact.body.contact.id,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await f.mutate(0, path + '/owner', {
          revision: 0,
          ownerMembershipId: f.memberships[2],
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await f.mutate(0, path + '/owner', {
          revision: 0,
          ownerMembershipId: f.memberships[1],
        })
      ).status,
    ).toBe(200);
    expect(
      (await f.mutate(0, f.path('members/' + f.memberships[1]), {}, 'delete'))
        .status,
    ).toBe(200);
    const agent = await f.agent();
    const saved = await agent.get('/api/v1/' + path).expect(200);
    expect(saved.body.deal).toMatchObject({ owner: null, revision: 2 });
    await agent
      .patch('/api/v1/' + path + '/move')
      .set('Origin', f.config.WEB_ORIGIN)
      .send({ revision: 2, pipelineId: pipe.id, stageId: pipe.stages[1]!.id })
      .expect(403);
  });

  it('creates independent pipelines and safely deletes empty ones', async () => {
    const existing = await pipeline();
    const stages = existing.stages.map(({ name, kind, probability }) => ({
      name,
      kind,
      probability,
    }));
    const result = await f.mutate(
      0,
      f.path('pipelines'),
      { name: 'Renewals', stages },
      'post',
    );
    expect(result.status).toBe(201);
    expect(
      (
        await f.mutate(
          0,
          f.path('pipelines'),
          { name: 'renewals', stages },
          'post',
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await f.mutate(
          0,
          f.path('pipelines/' + result.body.pipeline.id),
          { revision: 0 },
          'delete',
        )
      ).status,
    ).toBe(200);
  });
  it('clears deleted links and never exposes related data without its grant', async () => {
    const { deal: record } = await deal();
    const company = await f.mutate(
      0,
      f.path('companies'),
      { name: 'Northstar' },
      'post',
    );
    const contact = await f.mutate(
      0,
      f.path('contacts'),
      { firstName: 'Morgan' },
      'post',
    );
    const companyId = company.body.company.id as string;
    const contactId = contact.body.contact.id as string;
    const path = f.path('deals/' + record.id);
    const saved = await f.mutate(0, path, {
      revision: 0,
      companyId,
      contactId,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.deal).toMatchObject({
      company: { id: companyId },
      contact: { id: contactId },
      amount: '1485.70',
    });
    const grant = await f.db.permission.findUniqueOrThrow({
      where: { key: 'contacts.read' },
    });
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        roleId: f.roles.get('MEMBER')!,
        permissionId: grant.id,
      },
    });
    const member = await f.agent(1);
    await member
      .get('/api/v1/' + path)
      .expect(200)
      .expect(({ body }) => {
        expect(body.deal.contact).toBeNull();
        expect(body.deal.company.id).toBe(companyId);
      });
    expect(
      (
        await f.mutate(
          0,
          f.path('contacts/' + contactId),
          { revision: 0 },
          'delete',
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await f.mutate(
          0,
          f.path('companies/' + companyId),
          { revision: 0 },
          'delete',
        )
      ).status,
    ).toBe(200);
    const agent = await f.agent();
    await agent
      .get('/api/v1/' + path)
      .expect(200)
      .expect(({ body }) => {
        expect(body.deal).toMatchObject({
          revision: 3,
          contact: null,
          company: null,
        });
      });
  });
});
