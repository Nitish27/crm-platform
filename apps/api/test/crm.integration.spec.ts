import { randomUUID } from 'node:crypto';
import { SettingsFixture } from './settings-fixture.js';

describe('workspace CRM records', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  async function createCompany(index = 0, name = 'Northstar Design') {
    const result = await f.mutate(
      index,
      f.path('companies', f.organizations[index === 2 ? 1 : 0]!),
      { name, industry: 'Design', website: 'https://northstar.example' },
      'post',
    );
    expect(result.status).toBe(201);
    return result.body.company as { id: string; revision: number };
  }

  it('persists, links, searches, filters and revision-checks CRM records', async () => {
    const company = await createCompany();
    const unlinked = await f.mutate(
      0,
      f.path('contacts'),
      { firstName: 'Taylor' },
      'post',
    );
    expect(unlinked.status).toBe(201);
    const created = await f.mutate(
      0,
      f.path('contacts'),
      {
        firstName: 'Morgan',
        lastName: 'Lee',
        email: 'MORGAN@EXAMPLE.TEST',
        companyId: company.id,
      },
      'post',
    );
    expect(created.status).toBe(201);
    const { contact } = created.body;
    expect(contact).toMatchObject({
      email: 'morgan@example.test',
      revision: 0,
      company: { id: company.id, name: 'Northstar Design' },
    });
    const agent = await f.agent();
    const filtered = await agent
      .get('/api/v1/' + f.path('contacts'))
      .query({ q: 'morgan lee', companyId: company.id })
      .expect(200);
    expect(filtered.body.total).toBe(1);
    expect(filtered.body.contacts[0].id).toBe(contact.id);
    const path = f.path('contacts/' + contact.id);
    expect(
      (await agent.get('/api/v1/' + path).expect(200)).body.contact.id,
    ).toBe(contact.id);
    const saved = await f.mutate(0, path, {
      title: 'Director',
      revision: 0,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.contact).toMatchObject({
      revision: 1,
      title: 'Director',
      email: 'morgan@example.test',
      company: { id: company.id },
    });
    expect(
      (await f.mutate(0, path, { firstName: 'Stale', revision: 0 })).body.code,
    ).toBe('CRM_RECORD_CONFLICT');
    expect((await f.mutate(0, path, { revision: 0 }, 'delete')).status).toBe(
      409,
    );
    expect((await f.mutate(0, path, { revision: 1 }, 'delete')).status).toBe(
      200,
    );
    await agent.get('/api/v1/' + path).expect(404);
  });

  it('protects foreign records, company links and cursors', async () => {
    const company = await createCompany();
    const foreign = await createCompany(2);
    await expect(
      f.db.contact.create({
        data: {
          organizationId: f.organizations[0]!,
          companyId: foreign.id,
          firstName: 'Invalid relation',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
    const agent = await f.agent();
    await agent.get('/api/v1/' + f.path('companies/' + foreign.id)).expect(404);
    expect(
      (
        await f.mutate(0, f.path('companies/' + foreign.id), {
          name: 'Forged',
          revision: 0,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await f.mutate(
          0,
          f.path('contacts'),
          { firstName: 'Morgan', companyId: foreign.id },
          'post',
        )
      ).status,
    ).toBe(404);
    await agent
      .get('/api/v1/' + f.path('contacts'))
      .query({ companyId: foreign.id })
      .expect(404);
    await agent
      .get('/api/v1/' + f.path('companies'))
      .query({ cursor: foreign.id })
      .expect(400);
    await agent
      .get('/api/v1/' + f.path('companies'))
      .query({ cursor: company.id, q: 'unmatched' })
      .expect(400);
    await agent
      .get('/api/v1/' + f.path('companies/' + randomUUID()))
      .expect(404);
    expect(
      (
        await f.mutate(
          0,
          f.path('companies'),
          { name: 'Injected', organizationId: f.organizations[1] },
          'post',
        )
      ).status,
    ).toBe(400);
  });

  it('pages company searches and allows exactly one concurrent edit at a given revision', async () => {
    await createCompany(0, 'First Studio');
    await createCompany(0, 'Second Studio');
    const agent = await f.agent();
    const path = '/api/v1/' + f.path('companies');
    const first = await agent
      .get(path)
      .query({ q: 'studio', limit: 1 })
      .expect(200);
    expect(first.body.total).toBe(2);
    expect(first.body.companies).toHaveLength(1);
    const second = await agent
      .get(path)
      .query({ q: 'studio', limit: 1, cursor: first.body.nextCursor })
      .expect(200);
    expect(second.body.nextCursor).toBeNull();
    expect(second.body.companies[0].id).not.toBe(first.body.companies[0].id);
    const id = first.body.companies[0].id as string;
    const [a, b] = await Promise.all([
      f.mutate(0, f.path('companies/' + id), {
        name: 'Example A',
        revision: 0,
      }),
      f.mutate(0, f.path('companies/' + id), {
        name: 'Example B',
        revision: 0,
      }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(
      (await agent.get(path + '/' + id).expect(200)).body.company,
    ).toMatchObject({
      revision: 1,
      website: 'https://northstar.example',
      industry: 'Design',
    });
  });

  it('blocks deletion of a linked company until its contacts are unlinked', async () => {
    const company = await createCompany();
    const contact = await f.mutate(
      0,
      f.path('contacts'),
      { firstName: 'Morgan', companyId: company.id },
      'post',
    );
    expect(contact.status).toBe(201);
    const companyPath = f.path('companies/' + company.id);
    const blocked = await f.mutate(0, companyPath, { revision: 0 }, 'delete');
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('COMPANY_HAS_CONTACTS');
    expect(
      (
        await f.mutate(0, f.path('contacts/' + contact.body.contact.id), {
          firstName: 'Morgan',
          companyId: null,
          revision: 0,
        })
      ).status,
    ).toBe(200);
    expect(
      (await f.mutate(0, companyPath, { revision: 0 }, 'delete')).status,
    ).toBe(200);
  });

  it('enforces live grants and CSRF and records only safe audit details', async () => {
    const company = await createCompany();
    const path = f.path('companies/' + company.id);
    const agent = await f.agent(1);
    await agent.get('/api/v1/' + path).expect(200);
    const created = await f.mutate(
      1,
      f.path('contacts'),
      {
        firstName: 'PrivateContactName',
        email: 'private@example.test',
        phone: '555-0100',
        companyId: company.id,
      },
      'post',
    );
    expect(created.status).toBe(201);
    expect((await f.mutate(1, path, { revision: 0 }, 'delete')).status).toBe(
      403,
    );
    await agent
      .post('/api/v1/' + f.path('companies'))
      .send({ name: 'No proof' })
      .expect(403);
    await f.db.organizationMembership.update({
      where: { id: f.memberships[1]! },
      data: { roleId: f.roles.get('VIEWER')! },
    });
    await agent.get('/api/v1/' + f.path('contacts')).expect(200);
    expect(
      (await f.mutate(1, f.path('companies'), { name: 'Denied' }, 'post'))
        .status,
    ).toBe(403);
    const row = await f.db.auditLog.findFirstOrThrow({
      where: { resourceId: created.body.contact.id, action: 'contact.created' },
    });
    expect(row.organizationId).toBe(f.organizations[0]);
    expect(JSON.stringify(row)).not.toMatch(
      /private@example\.test|555-0100|PrivateContactName/,
    );
  });

  it('rechecks related-record grants without overwriting an unreadable company link', async () => {
    const company = await createCompany();
    const created = await f.mutate(
      0,
      f.path('contacts'),
      { firstName: 'Morgan', companyId: company.id },
      'post',
    );
    expect(created.status).toBe(201);
    const id = created.body.contact.id as string;
    const memberRole = f.roles.get('MEMBER')!;
    const orgId = f.organizations[0]!;
    const companyGrant = await f.db.rolePermission.findFirstOrThrow({
      where: {
        organizationId: orgId,
        roleId: memberRole,
        permission: { key: 'companies.read' },
      },
    });
    await f.db.rolePermission.deleteMany({ where: companyGrant });
    const agent = await f.agent(1);
    const path = f.path('contacts/' + id);
    expect(
      (await agent.get('/api/v1/' + path).expect(200)).body.contact.company,
    ).toBeNull();
    await agent
      .get('/api/v1/' + f.path('contacts'))
      .query({ companyId: company.id })
      .expect(404);
    expect(
      (await f.mutate(1, path, { revision: 0, title: 'Updated' })).status,
    ).toBe(200);
    expect(
      (await f.db.contact.findUniqueOrThrow({ where: { id } })).companyId,
    ).toBe(company.id);
    await f.db.rolePermission.create({ data: companyGrant });
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: orgId,
        roleId: memberRole,
        permission: { key: 'contacts.read' },
      },
    });
    const visibleCompany = await agent
      .get('/api/v1/' + f.path('companies/' + company.id))
      .expect(200);
    expect(visibleCompany.body.company.contactCount).toBeNull();
    await agent.get('/api/v1/' + path).expect(403);
  });
});
