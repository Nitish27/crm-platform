import { SettingsFixture } from './settings-fixture.js';

type Record = { kind: 'lead' | 'contact' | 'company' | 'deal'; id: string };

describe('activity log', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  const minutesAgo = (minutes: number) =>
    new Date(Date.now() - minutes * 60_000).toISOString();

  async function create(path: string, body: object, actor = 0) {
    const response = await f.mutate(actor, f.path(path), body, 'post');
    expect(response.status).toBe(201);
    return response.body;
  }
  async function company(): Promise<Record> {
    const body = await create('companies', { name: 'Helios Renewables' });
    return { kind: 'company', id: body.company.id };
  }
  async function contact(companyId: string | null = null): Promise<Record> {
    const body = await create('contacts', { firstName: 'Priya', companyId });
    return { kind: 'contact', id: body.contact.id };
  }
  async function deal(links: object = {}): Promise<Record> {
    const agent = await f.agent();
    const pipelines = await agent
      .get('/api/v1/' + f.path('pipelines'))
      .expect(200);
    const pipe = pipelines.body.pipelines[0];
    const body = await create('deals', {
      name: 'Solar fleet rollout',
      pipelineId: pipe.id,
      stageId: pipe.stages[0].id,
      ...links,
    });
    return { kind: 'deal', id: body.deal.id };
  }
  const call = (record: Record, extra: object = {}) => ({
    kind: 'CALL',
    record,
    title: 'Pricing walkthrough',
    body: 'Budget approved.',
    occurredAt: minutesAgo(30),
    outcome: 'CONNECTED',
    direction: 'OUTBOUND',
    durationMinutes: 12,
    ...extra,
  });
  async function list(query: object, actor = 0) {
    const agent = await f.agent(actor);
    const result = await agent
      .get('/api/v1/' + f.path('activities'))
      .query(query);
    return result;
  }

  it('logs a call with outcome, direction, length and author', async () => {
    await f.db.user.update({
      where: { id: f.users[0]! },
      data: { name: 'Maya Chen' },
    });
    const record = await contact();
    const occurredAt = minutesAgo(30);
    const { activity } = await create(
      'activities',
      call(record, { occurredAt }),
    );
    expect(activity).toMatchObject({
      kind: 'CALL',
      outcome: 'CONNECTED',
      direction: 'OUTBOUND',
      durationMinutes: 12,
      occurredAt,
      source: 'MEMBER',
      pinned: false,
      author: { membershipId: f.memberships[0], name: 'Maya Chen' },
    });
    const events = await f.db.auditLog.findMany({
      where: { resourceId: activity.id },
    });
    expect(events.map(({ action }) => action)).toEqual(['activity.created']);
    expect(JSON.stringify(events)).not.toContain('Pricing walkthrough');

    const meeting = await create('activities', {
      kind: 'MEETING',
      record,
      title: 'Quarterly review',
      occurredAt: minutesAgo(90),
      outcome: 'HELD',
    });
    expect(meeting.activity).toMatchObject({
      kind: 'MEETING',
      outcome: 'HELD',
      direction: null,
      durationMinutes: null,
      body: '',
    });
    const edited = await f.mutate(0, f.path('activities/' + activity.id), {
      kind: 'CALL',
      revision: 0,
      outcome: 'LEFT_VOICEMAIL',
      direction: 'INBOUND',
    });
    expect(edited.status).toBe(200);
    expect(edited.body.activity).toMatchObject({
      outcome: 'LEFT_VOICEMAIL',
      direction: 'INBOUND',
      revision: 1,
    });
  });

  it('rejects an outcome from the other type and a future time', async () => {
    const record = await contact();
    for (const body of [
      call(record, { kind: 'MEETING', direction: undefined }),
      call(record, { outcome: 'HELD' }),
      call(record, {
        occurredAt: new Date(Date.now() + 3_600_000).toISOString(),
      }),
      call(record, { durationMinutes: 1441 }),
      {
        ...call(record),
        direction: undefined,
        kind: 'MEETING',
        outcome: 'HELD',
        extra: true,
      },
    ])
      expect(
        (await f.mutate(0, f.path('activities'), body, 'post')).status,
      ).toBe(400);
    expect(
      await f.db.recordActivity.count({ where: { contactId: record.id } }),
    ).toBe(0);
  });

  it('saves a call and its follow-up together or not at all', async () => {
    const record = await contact();
    expect(
      (
        await f.mutate(
          0,
          f.path('activities'),
          call(record, { followUp: { title: '', dueDate: '2030-01-04' } }),
          'post',
        )
      ).status,
    ).toBe(400);
    expect(
      await f.db.recordActivity.count({ where: { contactId: record.id } }),
    ).toBe(0);

    await create(
      'activities',
      call(record, {
        followUp: { title: 'Send pricing', dueDate: '2030-01-04' },
      }),
    );
    const rows = await f.db.recordActivity.findMany({
      where: { contactId: record.id },
      orderBy: { kind: 'asc' },
    });
    expect(rows.map(({ kind }) => kind).sort()).toEqual(['CALL', 'TASK']);
    const followUp = rows.find((row) => row.kind === 'TASK')!;
    expect(followUp).toMatchObject({
      title: 'Send pricing',
      assigneeMembershipId: f.memberships[0],
      authorMembershipId: f.memberships[0],
      completedAt: null,
    });
    expect(followUp.dueDate!.toISOString()).toBe('2030-01-04T00:00:00.000Z');
    const events = await f.db.auditLog.findMany({
      where: { resourceId: { in: rows.map(({ id }) => id) } },
    });
    expect(events.map(({ action }) => action)).toEqual([
      'activity.created',
      'activity.created',
    ]);
  });

  it('orders by when it happened and filters by author, type, period, outcome and record type', async () => {
    const person = await contact();
    const opportunity = await deal();
    const yesterday = await create(
      'activities',
      call(person, {
        occurredAt: minutesAgo(24 * 60),
        outcome: 'NO_ANSWER',
        durationMinutes: null,
      }),
    );
    const note = await create('activities', {
      kind: 'NOTE',
      record: opportunity,
      title: 'Discovery recap',
      body: 'Two decision makers.',
    });
    const theirs = await create(
      'activities',
      { kind: 'NOTE', record: person, title: 'Member note', body: 'Hello.' },
      1,
    );
    const ids = (result: { body: { activities: { id: string }[] } }) =>
      result.body.activities.map(({ id }) => id);

    expect(ids(await list({}))).toEqual([
      theirs.activity.id,
      note.activity.id,
      yesterday.activity.id,
    ]);
    expect(ids(await list({ author: 'me' }))).toEqual([
      note.activity.id,
      yesterday.activity.id,
    ]);
    expect(ids(await list({ author: f.memberships[1] }))).toEqual([
      theirs.activity.id,
    ]);
    expect(ids(await list({ kind: 'CALL' }))).toEqual([yesterday.activity.id]);
    expect(ids(await list({ outcome: 'NO_ANSWER' }))).toEqual([
      yesterday.activity.id,
    ]);
    expect(ids(await list({ recordType: 'deal' }))).toEqual([note.activity.id]);
    expect(ids(await list({ from: minutesAgo(60) }))).toEqual([
      theirs.activity.id,
      note.activity.id,
    ]);
    expect(ids(await list({ to: minutesAgo(60) }))).toEqual([
      yesterday.activity.id,
    ]);
    expect(ids(await list({ author: 'automation' }))).toEqual([]);
    expect(ids(await list({ limit: 1 }))).toEqual([theirs.activity.id]);
    const next = await list({ limit: 2, cursor: note.activity.id });
    expect(ids(next)).toEqual([yesterday.activity.id]);

    const members = await f.db.permission.findUniqueOrThrow({
      where: { key: 'members.read' },
    });
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        roleId: f.roles.get('MEMBER')!,
        permissionId: members.id,
      },
    });
    expect((await list({ author: f.memberships[0] }, 1)).status).toBe(403);
    expect(ids(await list({ author: 'me' }, 1))).toEqual([theirs.activity.id]);
  });

  it('counts each type under the same filters', async () => {
    const person = await contact();
    await create('activities', call(person));
    await create('activities', call(person, { outcome: 'BUSY' }));
    await create('activities', {
      kind: 'NOTE',
      record: person,
      title: 'A',
      body: 'B',
    });
    const agent = await f.agent();
    const counts = await agent
      .get('/api/v1/' + f.path('activities/counts'))
      .expect(200);
    expect(counts.body.counts).toEqual({
      ALL: 3,
      CALL: 2,
      MEETING: 0,
      NOTE: 1,
      TASK: 0,
      FILE: 0,
      TAG: 0,
    });
    const busy = await agent
      .get('/api/v1/' + f.path('activities/counts'))
      .query({ outcome: 'BUSY' })
      .expect(200);
    expect(busy.body.counts).toMatchObject({ ALL: 1, CALL: 1, NOTE: 0 });
  });

  it('rolls up related records only within current grants', async () => {
    const account = await company();
    const person = await contact(account.id);
    const opportunity = await deal({
      companyId: account.id,
      contactId: person.id,
    });
    const other = await contact();
    const own = await create('activities', {
      kind: 'NOTE',
      record: account,
      title: 'Own',
      body: 'x',
    });
    const viaContact = await create('activities', {
      kind: 'NOTE',
      record: person,
      title: 'Contact',
      body: 'x',
    });
    const viaDeal = await create('activities', call(opportunity));
    await create('activities', {
      kind: 'NOTE',
      record: other,
      title: 'Unrelated',
      body: 'x',
    });
    const ids = (result: { body: { activities: { id: string }[] } }) =>
      result.body.activities.map(({ id }) => id).sort();
    const scope = { recordKind: 'company', recordId: account.id };

    expect(ids(await list(scope))).toEqual([own.activity.id]);
    expect(ids(await list({ ...scope, related: 'true' }, 1))).toEqual(
      [own.activity.id, viaContact.activity.id, viaDeal.activity.id].sort(),
    );
    expect(
      ids(
        await list({
          recordKind: 'contact',
          recordId: person.id,
          related: 'true',
        }),
      ),
    ).toEqual([viaContact.activity.id, viaDeal.activity.id].sort());
    expect(
      (
        await list({
          recordKind: 'deal',
          recordId: opportunity.id,
          related: 'true',
        })
      ).status,
    ).toBe(400);
    expect((await list({ related: 'true' })).status).toBe(400);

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
    expect(ids(await list({ ...scope, related: 'true' }, 1))).toEqual(
      [own.activity.id, viaContact.activity.id].sort(),
    );
    const agent = await f.agent(1);
    const counts = await agent
      .get('/api/v1/' + f.path('activities/counts'))
      .query({ ...scope, related: 'true' })
      .expect(200);
    expect(counts.body.counts).toMatchObject({ ALL: 2, CALL: 0 });
  });

  it('pins one note per record', async () => {
    const person = await contact();
    const first = await create('activities', {
      kind: 'NOTE',
      record: person,
      title: 'First',
      body: 'a',
    });
    const second = await create('activities', {
      kind: 'NOTE',
      record: person,
      title: 'Second',
      body: 'b',
    });
    const logged = await create('activities', call(person));
    const pin = (id: string, revision: number) =>
      f.mutate(0, f.path('activities/' + id), {
        kind: 'NOTE',
        revision,
        pinned: true,
      });
    expect((await pin(first.activity.id, 0)).body.activity.pinned).toBe(true);
    expect((await pin(second.activity.id, 0)).body.activity.pinned).toBe(true);
    const pinned = await list({
      recordKind: 'contact',
      recordId: person.id,
      pinned: 'true',
    });
    expect(pinned.body.activities.map(({ id }: { id: string }) => id)).toEqual([
      second.activity.id,
    ]);
    expect(
      await f.db.recordActivity.findUniqueOrThrow({
        where: { id: first.activity.id },
      }),
    ).toMatchObject({ pinnedAt: null, revision: 2 });
    expect(
      (
        await f.mutate(0, f.path('activities/' + logged.activity.id), {
          kind: 'CALL',
          revision: 0,
          pinned: true,
        })
      ).status,
    ).toBe(400);
    const unpinned = await f.mutate(
      0,
      f.path('activities/' + second.activity.id),
      {
        kind: 'NOTE',
        revision: 1,
        pinned: false,
      },
    );
    expect(unpinned.body.activity.pinned).toBe(false);
  });

  it('keeps the author name after the member is removed', async () => {
    await f.db.user.update({
      where: { id: f.users[1]! },
      data: { name: 'Arjun Mehta' },
    });
    const person = await contact();
    const note = await create(
      'activities',
      { kind: 'NOTE', record: person, title: 'Member note', body: 'Hello.' },
      1,
    );
    expect(note.activity.author).toEqual({
      membershipId: f.memberships[1],
      name: 'Arjun Mehta',
    });
    await f.db.user.update({
      where: { id: f.users[1]! },
      data: { name: 'Arjun M. Mehta' },
    });
    expect((await list({})).body.activities[0].author.name).toBe(
      'Arjun M. Mehta',
    );
    expect(
      (await f.mutate(0, f.path('members/' + f.memberships[1]), {}, 'delete'))
        .status,
    ).toBe(200);
    const after = await list({});
    expect(after.body.activities[0].author).toEqual({
      membershipId: null,
      name: 'Arjun M. Mehta',
    });
  });

  it('names other authors only to readers who can see members', async () => {
    const person = await contact();
    const mine = { kind: 'NOTE', record: person, body: 'Hello.' };
    await create('activities', { ...mine, title: 'Owner note' }, 0);
    await create('activities', { ...mine, title: 'Member note' }, 1);
    const former = await create(
      'activities',
      { ...mine, title: 'Former note' },
      0,
    );
    await f.db.recordActivity.update({
      where: {
        organizationId_id: {
          organizationId: f.organizations[0]!,
          id: former.activity.id,
        },
      },
      data: { authorMembershipId: null, authorName: 'Former teammate' },
    });
    const authors = async (actor: number) =>
      Object.fromEntries(
        (await list({}, actor)).body.activities.map(
          (activity: { title: string; author: unknown }) => [
            activity.title,
            activity.author,
          ],
        ),
      );
    expect((await authors(1))['Former note']).toEqual({
      membershipId: null,
      name: 'Former teammate',
    });

    const members = await f.db.permission.findUniqueOrThrow({
      where: { key: 'members.read' },
    });
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        roleId: f.roles.get('MEMBER')!,
        permissionId: members.id,
      },
    });
    expect(await authors(1)).toEqual({
      'Member note': {
        membershipId: f.memberships[1],
        name: 'Settings tester',
      },
      'Owner note': null,
      'Former note': null,
    });
  });

  it('marks workflow tasks as automation', async () => {
    const created = await f.mutate(
      0,
      f.path('workflows'),
      {
        name: 'Qualify inbound leads',
        definition: {
          trigger: { kind: 'LEAD_STATUS_CHANGED', status: 'QUALIFIED' },
          actions: [
            { kind: 'CREATE_TASK', title: 'Call this lead', dueInDays: 1 },
          ],
          delayMinutes: 0,
          requireApproval: false,
        },
      },
      'post',
    );
    expect(created.status).toBe(201);
    const workflow = created.body.workflow.id as string;
    expect(
      (
        await f.mutate(0, f.path(`workflows/${workflow}/state`), {
          revision: 0,
          enabled: true,
        })
      ).status,
    ).toBe(200);
    const lead = (await create('leads', { firstName: 'Taylor' })).lead
      .id as string;
    expect(
      (
        await f.mutate(0, f.path('leads/' + lead), {
          status: 'QUALIFIED',
          revision: 0,
        })
      ).status,
    ).toBe(200);
    let tasks: { source: string; author: unknown }[] = [];
    for (let attempt = 0; attempt < 40 && !tasks.length; attempt++) {
      tasks = (await list({ recordKind: 'lead', recordId: lead })).body
        .activities;
      if (!tasks.length)
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(tasks).toMatchObject([{ source: 'AUTOMATION', author: null }]);
    expect((await list({ author: 'automation' })).body.activities).toHaveLength(
      1,
    );
  });
});
