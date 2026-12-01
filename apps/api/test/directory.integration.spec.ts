import { SettingsFixture } from './settings-fixture.js';

describe('CRM directory extensions', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  async function contact(
    actor = 0,
    firstName = 'Morgan',
    email = 'morgan@example.test',
  ) {
    const organizationId = f.organizations[actor === 2 ? 1 : 0]!;
    const response = await f.mutate(
      actor,
      f.path('contacts', organizationId),
      { firstName, email },
      'post',
    );
    expect(response.status).toBe(201);
    const { id, revision } = response.body.contact as {
      id: string;
      revision: number;
    };
    return { id, revision };
  }
  const path = (suffix: string) => f.path('directory/' + suffix);

  it('presents typed fields and preserves personal saved filters', async () => {
    const record = await contact();
    const created = await f.mutate(
      0,
      path('fields'),
      { kind: 'contact', name: 'Score', type: 'number' },
      'post',
    );
    expect(created.status).toBe(201);
    const fieldId = created.body.field.id as string;
    const values = {
      kind: 'contact',
      id: record.id,
      revision: 0,
      values: { [fieldId]: 42 },
    };
    expect(
      (
        await f.mutate(0, path('values'), {
          ...values,
          values: { [fieldId]: 'wrong' },
        })
      ).status,
    ).toBe(400);
    expect((await f.mutate(0, path('values'), values)).status).toBe(200);
    const filters = {
      q: 'Morgan',
      sort: 'name',
      fieldId,
      fieldValue: '42',
      columns: ['summary', fieldId],
    };
    const saved = await f.mutate(
      0,
      path('views'),
      { kind: 'contact', name: 'Scored', filters },
      'post',
    );
    expect(saved.status).toBe(201);
    const owner = await f.agent();
    await owner
      .get('/api/v1/' + path('records'))
      .query({ kind: 'contact', q: 'Morgan', fieldId, fieldValue: '42' })
      .expect(200)
      .expect(({ body }) =>
        expect(body.records[0]).toMatchObject({
          id: record.id,
          values: { [fieldId]: 42 },
        }),
      );
    const member = await f.agent(1);
    await member
      .get('/api/v1/' + path('views'))
      .query({ kind: 'contact' })
      .expect(200)
      .expect(({ body }) => expect(body.views).toEqual([]));
    expect(
      (
        await f.mutate(
          1,
          path('views/' + saved.body.view.id),
          { revision: 0 },
          'delete',
        )
      ).status,
    ).toBe(404);
  });

  it('searches readable records across types and rolls back a stale bulk request', async () => {
    const a = await contact();
    const b = await contact(0, 'Morgan Team');
    await contact(2, 'Morgan foreign');
    const owner = await f.agent();
    await owner
      .get('/api/v1/' + path('search'))
      .query({ q: 'Morgan' })
      .expect(200)
      .expect(({ body }) =>
        expect(
          body.records.map((item: { id: string }) => item.id).sort(),
        ).toEqual([a.id, b.id].sort()),
      );
    expect(
      (
        await f.mutate(
          0,
          path('bulk'),
          {
            kind: 'contact',
            records: [a, { ...b, revision: 9 }],
            action: 'tag',
            title: 'Priority',
          },
          'post',
        )
      ).status,
    ).toBe(409);
    expect(
      await f.db.recordActivity.count({
        where: { organizationId: f.organizations[0]! },
      }),
    ).toBe(0);
    expect(
      (
        await f.mutate(
          0,
          path('bulk'),
          {
            kind: 'contact',
            records: [a, b],
            action: 'assign',
            ownerMembershipId: f.memberships[1],
          },
          'post',
        )
      ).status,
    ).toBe(200);
  });

  it('previews and imports CSV atomically and protects spreadsheet exports', async () => {
    const valid =
      'firstName,lastName,email\r\n"=IMPORT(A1)",Lee,amy@example.test\r\n';
    const preview = await f.mutate(
      0,
      path('import'),
      { kind: 'contact', csv: valid, preview: true },
      'post',
    );
    expect(preview.status).toBe(200);
    expect(preview.body).toMatchObject({ rows: 1, imported: 0, errors: [] });
    expect(
      await f.db.contact.count({
        where: { organizationId: f.organizations[0]! },
      }),
    ).toBe(0);
    const invalid = await f.mutate(
      0,
      path('import'),
      {
        kind: 'contact',
        csv: valid + 'Taylor,Lee,invalid\r\n',
        preview: false,
      },
      'post',
    );
    expect(invalid.body).toMatchObject({
      rows: 2,
      imported: 0,
      errors: [{ row: 3 }],
    });
    const saved = await f.mutate(
      0,
      path('import'),
      { kind: 'contact', csv: valid, preview: false },
      'post',
    );
    expect(saved.body.imported).toBe(1);
    const agent = await f.agent();
    const csv = await agent
      .get('/api/v1/' + path('export'))
      .query({ kind: 'contact' })
      .expect(200);
    expect(csv.text).toContain("'=IMPORT(A1)");
  });

  it('suggests duplicates and merges records while preserving workspace relations', async () => {
    const keep = await contact();
    const source = await contact(0, 'Morgan duplicate');
    const note = await f.mutate(
      0,
      f.path('activities'),
      {
        kind: 'NOTE',
        record: { kind: 'contact', id: source.id },
        title: 'Follow-up',
        body: 'Keep the activity.',
      },
      'post',
    );
    expect(note.status).toBe(201);
    const agent = await f.agent();
    await agent
      .get('/api/v1/' + path('duplicates'))
      .query({ kind: 'contact', id: keep.id })
      .expect(200)
      .expect(({ body }) => expect(body.records[0].id).toBe(source.id));
    expect(
      (
        await f.mutate(
          0,
          path('merge'),
          { kind: 'contact', keep, source },
          'post',
        )
      ).status,
    ).toBe(200);
    await agent.get('/api/v1/' + f.path('contacts/' + source.id)).expect(404);
    const reparented = await f.db.recordActivity.findUnique({
      where: { id: note.body.activity.id },
    });
    expect(reparented?.contactId).toBe(keep.id);
  });
  it('omits related IDs from an export when the related-record grant changes', async () => {
    const created = await f.mutate(
      0,
      f.path('companies'),
      { name: 'Northstar' },
      'post',
    );
    expect(created.status).toBe(201);
    const companyId = created.body.company.id as string;
    expect(
      (
        await f.mutate(
          0,
          f.path('contacts'),
          { firstName: 'Morgan', companyId },
          'post',
        )
      ).status,
    ).toBe(201);
    const roleId = f.roles.get('MANAGER')!;
    await f.db.organizationMembership.update({
      where: { id: f.memberships[1]! },
      data: { roleId },
    });
    const manager = await f.agent(1);
    const url = '/api/v1/' + path('export');
    expect(
      (await manager.get(url).query({ kind: 'contact' }).expect(200)).text,
    ).toContain(companyId);
    const grant = await f.db.permission.findUniqueOrThrow({
      where: { key: 'companies.read' },
    });
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        roleId,
        permissionId: grant.id,
      },
    });
    const csv = (await manager.get(url).query({ kind: 'contact' }).expect(200))
      .text;
    expect(csv).toContain('Morgan');
    expect(csv).not.toContain(companyId);
  });
});
