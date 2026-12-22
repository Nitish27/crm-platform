import { SettingsFixture } from './settings-fixture.js';

describe('lead lifecycle and CRM ownership', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  async function lead() {
    const response = await f.mutate(
      0,
      f.path('leads'),
      {
        firstName: 'Morgan',
        lastName: 'Lee',
        email: 'morgan@example.test',
        companyName: 'Northstar',
      },
      'post',
    );
    expect(response.status).toBe(201);
    return response.body.lead as { id: string; revision: number };
  }

  it('creates, scopes and filters leads by stage and responsibility', async () => {
    const record = await lead();
    const path = f.path('leads/' + record.id);
    const agent = await f.agent();
    const first = await agent.get('/api/v1/' + path).expect(200);
    expect(first.body.lead).toMatchObject({
      status: 'NEW',
      owner: { id: f.memberships[0] },
    });
    const updated = await f.mutate(0, path, {
      revision: 0,
      status: 'QUALIFIED',
    });
    expect(updated.status).toBe(200);
    expect(updated.body.lead).toMatchObject({
      revision: 1,
      email: 'morgan@example.test',
    });
    await agent
      .get('/api/v1/' + f.path('leads'))
      .query({ status: 'QUALIFIED', owner: 'mine', q: 'morgan lee' })
      .expect(200)
      .expect(({ body }) => {
        expect(body.total).toBe(1);
        expect(body.leads[0].id).toBe(record.id);
      });
    const other = await f.agent(2);
    await other
      .get('/api/v1/' + f.path('leads/' + record.id, f.organizations[1]!))
      .expect(404);
    expect(
      (await f.mutate(0, path, { revision: 0, status: 'ATTEMPTING' })).body
        .code,
    ).toBe('CRM_RECORD_CONFLICT');
    expect(
      (await f.mutate(0, path, { revision: 1, status: 'CONVERTED' })).status,
    ).toBe(400);
    expect((await f.mutate(0, path, { revision: 1 }, 'delete')).status).toBe(
      200,
    );
  });

  it('protects assignments and clears them across CRM records on membership removal', async () => {
    const record = await lead();
    const contact = await f.mutate(
      0,
      f.path('contacts'),
      { firstName: 'Taylor' },
      'post',
    );
    const company = await f.mutate(
      0,
      f.path('companies'),
      { name: 'Design Studio' },
      'post',
    );
    const paths = [
      f.path('leads/' + record.id),
      f.path('contacts/' + contact.body.contact.id),
      f.path('companies/' + company.body.company.id),
    ];
    for (const path of paths) {
      expect(
        (
          await f.mutate(1, path + '/owner', {
            ownerMembershipId: f.memberships[1],
            revision: 0,
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await f.mutate(0, path + '/owner', {
            ownerMembershipId: f.memberships[2],
            revision: 0,
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await f.mutate(0, path + '/owner', {
            ownerMembershipId: f.memberships[1],
            revision: 0,
          })
        ).status,
      ).toBe(200);
    }
    expect(
      (await f.mutate(0, f.path('members/' + f.memberships[1]), {}, 'delete'))
        .status,
    ).toBe(200);
    const agent = await f.agent();
    for (const path of paths) {
      const { body } = await agent.get('/api/v1/' + path).expect(200);
      expect(Object.values(body)[0]).toMatchObject({
        revision: 2,
        owner: null,
      });
    }
  });

  it('converts a qualified lead at most once, preserving responsibility and audit privacy', async () => {
    const record = await lead();
    const path = f.path('leads/' + record.id);
    const convert = (revision: number) =>
      f.mutate(
        0,
        path + '/convert',
        { revision, company: { mode: 'new' } },
        'post',
      );
    expect((await convert(0)).status).toBe(409);
    expect(
      (await f.mutate(0, path, { revision: 0, status: 'QUALIFIED' })).status,
    ).toBe(200);
    const [first, second] = await Promise.all([convert(1), convert(1)]);
    expect([first.status, second.status].sort()).toEqual([200, 409]);
    const { lead: converted } = (first.status === 200 ? first : second).body;
    expect(converted).toMatchObject({
      status: 'CONVERTED',
      convertedContact: { name: 'Morgan Lee' },
      convertedCompany: { name: 'Northstar' },
      revision: 2,
    });
    const agent = await f.agent();
    const contactPath = f.path('contacts/' + converted.convertedContact.id);
    const saved = await agent.get('/api/v1/' + contactPath).expect(200);
    expect(saved.body.contact).toMatchObject({
      owner: { id: f.memberships[0] },
      company: { id: converted.convertedCompany.id },
    });
    const audit = await f.db.auditLog.findMany({
      where: { organizationId: f.organizations[0]!, action: 'lead.converted' },
    });
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit)).not.toContain('morgan@example.test');
    expect((await f.mutate(0, path, { revision: 2 }, 'delete')).status).toBe(
      409,
    );
    expect(
      (await f.mutate(0, contactPath, { revision: 0 }, 'delete')).status,
    ).toBe(200);
    const history = await agent.get('/api/v1/' + path).expect(200);
    expect(history.body.lead).toMatchObject({
      status: 'CONVERTED',
      convertedContact: null,
    });
  });
  it('keeps conversion atomic when the company or contact permissions are unavailable', async () => {
    const record = await lead();
    const path = f.path('leads/' + record.id);
    expect(
      (await f.mutate(0, path, { revision: 0, status: 'QUALIFIED' })).status,
    ).toBe(200);
    const foreignOrganizationId = f.organizations[1]!;
    const foreignCompany = await f.mutate(
      2,
      f.path('companies', foreignOrganizationId),
      { name: 'Foreign' },
      'post',
    );
    expect(foreignCompany.status).toBe(201);
    const agent = await f.agent();
    await agent
      .post('/api/v1/' + path + '/convert')
      .set('Origin', f.config.WEB_ORIGIN)
      .send({ revision: 1, company: { mode: 'none' } })
      .expect(403);
    expect(
      (
        await f.mutate(
          0,
          path + '/convert',
          {
            revision: 1,
            company: {
              mode: 'existing',
              companyId: foreignCompany.body.company.id,
            },
          },
          'post',
        )
      ).status,
    ).toBe(404);
    await expect(
      f.db.lead.update({
        where: { id: record.id },
        data: { ownerMembershipId: f.memberships[2]! },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });

    const grant = await f.db.permission.findUniqueOrThrow({
      where: { key: 'contacts.create' },
    });
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        roleId: f.roles.get('MEMBER')!,
        permissionId: grant.id,
      },
    });
    expect(
      (
        await f.mutate(
          1,
          path + '/convert',
          { revision: 1, company: { mode: 'new' } },
          'post',
        )
      ).status,
    ).toBe(403);
    expect(
      await f.db.contact.count({
        where: { organizationId: f.organizations[0]! },
      }),
    ).toBe(0);
    expect(
      await f.db.company.count({
        where: { organizationId: f.organizations[0]! },
      }),
    ).toBe(0);
    const unchanged = await agent.get('/api/v1/' + path).expect(200);
    expect(unchanged.body.lead).toMatchObject({
      status: 'QUALIFIED',
      revision: 1,
    });

    const company = await f.mutate(
      0,
      f.path('companies'),
      { name: 'Existing studio' },
      'post',
    );
    const result = await f.mutate(
      0,
      path + '/convert',
      {
        revision: 1,
        company: { mode: 'existing', companyId: company.body.company.id },
      },
      'post',
    );
    expect(result.status).toBe(200);
    expect(result.body.lead.convertedCompany.id).toBe(company.body.company.id);
    expect(
      await f.db.company.count({
        where: { organizationId: f.organizations[0]! },
      }),
    ).toBe(1);
  });
});
