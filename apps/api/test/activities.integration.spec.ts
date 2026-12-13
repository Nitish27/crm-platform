import { SettingsFixture } from './settings-fixture.js';

describe('workspace record activities', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  async function contact(actor = 0) {
    const organizationId = f.organizations[actor === 2 ? 1 : 0]!;
    const response = await f.mutate(
      actor,
      f.path('contacts', organizationId),
      { firstName: 'Morgan' },
      'post',
    );
    expect(response.status).toBe(201);
    return { kind: 'contact' as const, id: response.body.contact.id as string };
  }

  it('creates, searches, edits and removes notes with revision and audit guards', async () => {
    const record = await contact();
    const created = await f.mutate(
      0,
      f.path('activities'),
      {
        kind: 'NOTE',
        record,
        title: 'Discovery call',
        body: 'Private customer notes.\nFollow up Thursday.',
      },
      'post',
    );
    expect(created.status).toBe(201);
    const id = created.body.activity.id as string;
    const path = f.path('activities/' + id);
    const agent = await f.agent();
    await agent
      .get('/api/v1/' + f.path('activities'))
      .query({ recordKind: 'contact', recordId: record.id, q: 'Discovery' })
      .expect(200)
      .expect(({ body }) =>
        expect(body.activities[0]).toMatchObject({
          id,
          revision: 0,
          record: { ...record, name: 'Morgan' },
        }),
      );
    const update = await f.mutate(0, path, {
      kind: 'NOTE',
      revision: 0,
      body: 'Revised context',
    });
    expect(update.status).toBe(200);
    expect(update.body.activity.title).toBe('Discovery call');
    expect(
      (await f.mutate(0, path, { kind: 'NOTE', revision: 0, body: 'Stale' }))
        .status,
    ).toBe(409);
    const events = await f.db.auditLog.findMany({
      where: { organizationId: f.organizations[0]!, resourceId: id },
    });
    expect(events.map((event) => event.action).sort()).toEqual([
      'activity.created',
      'activity.updated',
    ]);
    expect(JSON.stringify(events)).not.toContain('Discovery call');
    expect((await f.mutate(0, path, { revision: 1 }, 'delete')).status).toBe(
      200,
    );
  });

  it('assigns tasks, filters My Tasks and protects completion from concurrent stale writes', async () => {
    const record = await contact();
    const create = await f.mutate(
      0,
      f.path('activities'),
      {
        kind: 'TASK',
        record,
        title: 'Send proposal',
        dueDate: '2000-01-01',
      },
      'post',
    );
    expect(create.status).toBe(201);
    const id = create.body.activity.id as string;
    expect(create.body.activity.assignee.id).toBe(f.memberships[0]);
    const path = f.path('activities/' + id);
    expect(
      (
        await f.mutate(1, path, {
          kind: 'TASK',
          revision: 0,
          assigneeMembershipId: f.memberships[1],
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await f.mutate(0, path, {
          kind: 'TASK',
          revision: 0,
          assigneeMembershipId: f.memberships[2],
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await f.mutate(0, path, {
          kind: 'TASK',
          revision: 0,
          assigneeMembershipId: f.memberships[1],
        })
      ).status,
    ).toBe(200);
    const member = await f.agent(1);
    await member
      .get('/api/v1/' + f.path('activities'))
      .query({ kind: 'TASK', mine: 'true', taskState: 'overdue' })
      .expect(200)
      .expect(({ body }) => expect(body.activities[0].id).toBe(id));
    const results = await Promise.all(
      [0, 1].map((actor) =>
        f.mutate(actor, path, { kind: 'TASK', revision: 1, completed: true }),
      ),
    );
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    expect(
      (await f.mutate(0, f.path('members/' + f.memberships[1]), {}, 'delete'))
        .status,
    ).toBe(200);
    const owner = await f.agent();
    await owner
      .get('/api/v1/' + f.path('activities'))
      .query({ kind: 'TASK', taskState: 'completed' })
      .expect(200)
      .expect(({ body }) =>
        expect(body.activities[0]).toMatchObject({
          id,
          revision: 3,
          assignee: null,
        }),
      );
  });

  it('protects parent and tag scope across tenants and current grants', async () => {
    const record = await contact();
    const foreign = await contact(2);
    const tagged = await f.mutate(
      0,
      f.path('activities'),
      { kind: 'TAG', record, title: 'Priority' },
      'post',
    );
    expect(tagged.status).toBe(201);
    expect(
      (
        await f.mutate(
          0,
          f.path('activities'),
          { kind: 'TAG', record, title: 'priority' },
          'post',
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await f.mutate(
          0,
          f.path('activities'),
          { kind: 'TAG', record: foreign, title: 'Priority' },
          'post',
        )
      ).status,
    ).toBe(404);
    const permission = await f.db.permission.findUniqueOrThrow({
      where: { key: 'contacts.read' },
    });
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        roleId: f.roles.get('MEMBER')!,
        permissionId: permission.id,
      },
    });
    const member = await f.agent(1);
    await member
      .get('/api/v1/' + f.path('activities'))
      .expect(200)
      .expect(({ body }) => expect(body.total).toBe(0));
    await member
      .get('/api/v1/' + f.path('activities'))
      .query({ recordKind: 'contact', recordId: record.id })
      .expect(404);
  });

  it('validates upload bytes, serves exact authenticated downloads, and cascades files with their record', async () => {
    const record = await contact();
    const payload = Buffer.from('Customer meeting notes\n'.repeat(10000));
    const input = {
      record,
      name: 'meeting.txt',
      content: payload.toString('base64'),
    };
    const created = await f.mutate(
      0,
      f.path('activities/files'),
      input,
      'post',
    );
    expect(created.status).toBe(201);
    const id = created.body.activity.id as string;
    expect(created.body.activity).toMatchObject({
      kind: 'FILE',
      file: { name: 'meeting.txt', size: payload.length },
    });
    expect(created.body.activity.file).not.toHaveProperty('content');
    expect(
      (
        await f.mutate(
          0,
          f.path('activities/files'),
          { ...input, name: 'meeting.png' },
          'post',
        )
      ).status,
    ).toBe(400);
    const agent = await f.agent();
    const path = '/api/v1/' + f.path('activities/' + id + '/file');
    const downloaded = await agent
      .get(path)
      .expect(200)
      .expect('Content-Type', /application\/octet-stream/)
      .expect('Content-Disposition', /attachment.*meeting\.txt/)
      .expect('Cache-Control', 'no-store');
    expect(downloaded.body).toEqual(payload);
    const foreign = await f.agent(2);
    await foreign
      .get(
        '/api/v1/' + f.path('activities/' + id + '/file', f.organizations[1]!),
      )
      .expect(404);
    expect(
      (
        await f.mutate(
          0,
          f.path('contacts/' + record.id),
          { revision: 0 },
          'delete',
        )
      ).status,
    ).toBe(200);
    await agent.get(path).expect(404);
  });
  it('enforces upload size and CSRF and rechecks parent access on download', async () => {
    const record = await contact();
    const uploadPath = f.path('activities/files');
    const input = {
      record,
      name: 'memo.txt',
      content: Buffer.from('memo').toString('base64'),
    };
    const agent = await f.agent();
    await agent
      .post('/api/v1/' + uploadPath)
      .set('Origin', f.config.WEB_ORIGIN)
      .send(input)
      .expect(403);
    const large = {
      ...input,
      content: Buffer.alloc(1024 * 1024 + 8192, 65).toString('base64'),
    };
    expect((await f.mutate(0, uploadPath, large, 'post')).status).toBe(413);
    expect(
      await f.db.recordActivity.count({
        where: { organizationId: f.organizations[0]! },
      }),
    ).toBe(0);

    const created = await f.mutate(0, uploadPath, input, 'post');
    expect(created.status).toBe(201);
    const viewerRole = f.roles.get('VIEWER')!;
    await f.db.organizationMembership.update({
      where: { id: f.memberships[1]! },
      data: { roleId: viewerRole },
    });
    const viewer = await f.agent(1);
    const download =
      '/api/v1/' + f.path('activities/' + created.body.activity.id + '/file');
    await viewer.get(download).expect(200);
    expect((await f.mutate(1, uploadPath, input, 'post')).status).toBe(403);
    const grant = await f.db.permission.findUniqueOrThrow({
      where: { key: 'contacts.read' },
    });
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        roleId: viewerRole,
        permissionId: grant.id,
      },
    });
    await viewer.get(download).expect(404);
  });
});
