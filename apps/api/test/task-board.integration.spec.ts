import {
  activityListSchema,
  activityResultSchema,
  taskSummarySchema,
  type ActivityView,
} from '@crm/contracts';
import { SettingsFixture } from './settings-fixture.js';

const day = (offset: number) =>
  new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);

describe('task board', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  async function contact(actor = 0) {
    const response = await f.mutate(
      actor,
      f.path('contacts', f.organizations[actor === 2 ? 1 : 0]!),
      { firstName: 'Morgan' },
      'post',
    );
    expect(response.status).toBe(201);
    return { kind: 'contact' as const, id: response.body.contact.id as string };
  }
  async function addTask(
    record: { kind: string; id: string },
    title: string,
    fields: object = {},
  ): Promise<ActivityView> {
    const response = await f.mutate(
      0,
      f.path('activities'),
      { kind: 'TASK', record, title, ...fields },
      'post',
    );
    expect(response.status).toBe(201);
    return activityResultSchema.parse(response.body).activity;
  }
  const change = (id: string, body: object, actor = 0) =>
    f.mutate(actor, f.path('activities/' + id), { kind: 'TASK', ...body });
  async function list(query: object, actor = 0) {
    const agent = await f.agent(actor);
    const { body } = await agent
      .get('/api/v1/' + f.path('activities'))
      .query({ kind: 'TASK', ...query })
      .expect(200);
    return activityListSchema.parse(body);
  }
  const titles = async (query: object) =>
    (await list(query)).activities.map(({ title }) => title);

  it('starts tasks as normal work to do and gives other activities no status', async () => {
    const record = await contact();
    expect(await addTask(record, 'Call back')).toMatchObject({
      status: 'TODO',
      priority: 'NORMAL',
    });
    expect(
      await addTask(record, 'Chase legal', {
        status: 'WAITING',
        priority: 'HIGH',
      }),
    ).toMatchObject({ status: 'WAITING', priority: 'HIGH' });
    const note = await f.mutate(
      0,
      f.path('activities'),
      { kind: 'NOTE', record, title: 'Call', body: 'Notes' },
      'post',
    );
    expect(note.body.activity).toMatchObject({ status: null, priority: null });
  });

  it('moves a task through its statuses and returns a reopened task to its stage', async () => {
    const { id } = await addTask(await contact(), 'Send proposal');
    const waiting = await change(id, { revision: 0, status: 'WAITING' });
    expect(waiting.body.activity).toMatchObject({
      status: 'WAITING',
      completedAt: null,
      revision: 1,
    });
    const done = await change(id, { revision: 1, status: 'DONE' });
    expect(done.body.activity.status).toBe('DONE');
    expect(done.body.activity.completedAt).not.toBeNull();
    const again = await change(id, { revision: 2, status: 'DONE' });
    expect(again.body.activity.revision).toBe(2);
    const reopened = await change(id, { revision: 2, completed: false });
    expect(reopened.body.activity).toMatchObject({
      status: 'WAITING',
      completedAt: null,
    });
    const ticked = await change(id, { revision: 3, completed: true });
    expect(ticked.body.activity.status).toBe('DONE');
    expect((await change(id, { revision: 3, status: 'TODO' })).body.code).toBe(
      'CRM_RECORD_CONFLICT',
    );
    expect(
      (await change(id, { revision: 4, status: 'TODO', completed: true }))
        .status,
    ).toBe(400);
    const actions = await f.db.auditLog.findMany({
      where: { resourceId: id },
      select: { action: true },
    });
    expect(actions.map(({ action }) => action).sort()).toEqual([
      'activity.completed',
      'activity.completed',
      'activity.created',
      'activity.reopened',
      'activity.updated',
    ]);
  });

  it('filters by status, due day, priority and assignee with true totals', async () => {
    const record = await contact();
    await addTask(record, 'Late', { dueDate: day(-2), priority: 'HIGH' });
    await addTask(record, 'Today', { dueDate: day(0), status: 'IN_PROGRESS' });
    await addTask(record, 'Tomorrow', { dueDate: day(1) });
    await addTask(record, 'In a week', { dueDate: day(7) });
    await addTask(record, 'Far', { dueDate: day(8) });
    await addTask(record, 'Someday', { assigneeMembershipId: null });
    const open = { sort: 'due', taskState: 'open' };
    expect(await titles({ ...open, due: 'overdue' })).toEqual(['Late']);
    expect(await titles({ ...open, due: 'today' })).toEqual(['Today']);
    expect(await titles({ ...open, due: 'next7' })).toEqual([
      'Tomorrow',
      'In a week',
    ]);
    expect(await titles({ ...open, due: 'later' })).toEqual(['Far']);
    expect(await titles({ ...open, due: 'none' })).toEqual(['Someday']);
    expect(await titles({ taskStatus: 'IN_PROGRESS' })).toEqual(['Today']);
    expect(await titles({ priority: 'HIGH' })).toEqual(['Late']);
    expect(await titles({ assignee: 'unassigned' })).toEqual(['Someday']);
    expect((await list({ assignee: f.memberships[0]! })).total).toBe(5);

    const first = await list({ taskStatus: 'TODO', sort: 'due', limit: 2 });
    expect(first).toMatchObject({ total: 5 });
    const second = await list({
      taskStatus: 'TODO',
      sort: 'due',
      limit: 3,
      cursor: first.nextCursor,
    });
    expect(
      [...first.activities, ...second.activities].map(({ title }) => title),
    ).toEqual(['Late', 'Tomorrow', 'In a week', 'Far', 'Someday']);
  });

  it('lists finished tasks newest first within a number of days', async () => {
    const record = await contact();
    for (const [title, ago] of [
      ['Yesterday', 1],
      ['Last week', 7],
      ['Last month', 30],
    ] as const) {
      const { id } = await addTask(record, title);
      await f.db.recordActivity.update({
        where: { id },
        data: { completedAt: new Date(Date.now() - ago * 864e5) },
      });
    }
    const done = { taskStatus: 'DONE', sort: 'completed' };
    expect(await titles({ ...done, completedDays: 14 })).toEqual([
      'Yesterday',
      'Last week',
    ]);
    const first = await list({ ...done, limit: 2 });
    expect(first.total).toBe(3);
    expect(
      await titles({ ...done, limit: 2, cursor: first.nextCursor }),
    ).toEqual(['Last month']);
  });

  it('summarizes one member or everyone, and counts people only for those who may see them', async () => {
    const record = await contact();
    await addTask(record, 'Late', { dueDate: day(-1), priority: 'HIGH' });
    await addTask(record, 'Today', { dueDate: day(0) });
    const theirs = await addTask(record, 'Theirs', {
      dueDate: day(-3),
      assigneeMembershipId: f.memberships[1]!,
    });
    await addTask(record, 'Nobody', { assigneeMembershipId: null });
    const summary = async (actor: number, scope: string) =>
      taskSummarySchema.parse(
        (
          await (
            await f.agent(actor)
          )
            .get('/api/v1/' + f.path('activities/tasks/summary'))
            .query({ scope })
            .expect(200)
        ).body,
      );
    expect(await summary(0, 'mine')).toEqual({
      today: day(0),
      counts: { open: 2, overdue: 1, today: 1, high: 1 },
      assignees: null,
      moreAssignees: 0,
    });
    const all = await summary(0, 'all');
    expect(all.counts).toEqual({ open: 4, overdue: 2, today: 1, high: 1 });
    expect(all.assignees).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: f.memberships[0] }),
        expect.objectContaining({ id: f.memberships[1] }),
      ]),
    );
    expect((await summary(1, 'mine')).counts.open).toBe(1);

    const grant = await f.db.permission.findUniqueOrThrow({
      where: { key: 'members.read' },
    });
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        roleId: f.roles.get('MEMBER')!,
        permissionId: grant.id,
      },
    });
    expect((await summary(1, 'all')).assignees).toBeNull();
    const member = await f.agent(1);
    await member
      .get('/api/v1/' + f.path('activities'))
      .query({ kind: 'TASK', assignee: f.memberships[0]! })
      .expect(403);
    const { body } = await member
      .get('/api/v1/' + f.path('activities/' + theirs.id))
      .expect(200);
    expect(body.activity.assignee).toBeNull();
  });

  it('reads one task with its deal value and never across workspaces or lost grants', async () => {
    const pipeline = await f.mutate(
      0,
      f.path('pipelines'),
      {
        name: 'Renewals',
        stages: [
          { name: 'Qualified', kind: 'OPEN', probability: 30 },
          { name: 'Won', kind: 'WON', probability: 100 },
          { name: 'Lost', kind: 'LOST', probability: 0 },
        ],
      },
      'post',
    );
    expect(pipeline.status).toBe(201);
    const { id: pipelineId, stages } = pipeline.body.pipeline;
    const deal = await f.mutate(
      0,
      f.path('deals'),
      { name: 'Renewal', amount: '54000', pipelineId, stageId: stages[0].id },
      'post',
    );
    expect(deal.status).toBe(201);
    const task = await addTask(
      { kind: 'deal', id: deal.body.deal.id },
      'Send proposal',
    );
    const path = '/api/v1/' + f.path('activities/' + task.id);
    const owner = await f.agent();
    const { body } = await owner.get(path).expect(200);
    expect(Number(body.activity.record.deal.amount)).toBe(54000);
    expect(body.activity.record.deal).toMatchObject({
      currency: 'USD',
      stage: 'Qualified',
    });
    const foreign = await f.agent(2);
    await foreign
      .get('/api/v1/' + f.path('activities/' + task.id, f.organizations[1]!))
      .expect(404);
    const grant = await f.db.permission.findUniqueOrThrow({
      where: { key: 'deals.read' },
    });
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        roleId: f.roles.get('MEMBER')!,
        permissionId: grant.id,
      },
    });
    await (await f.agent(1)).get(path).expect(404);
  });

  it('refuses a move by a viewer and keeps the database consistent', async () => {
    const record = await contact();
    const { id } = await addTask(record, 'Send proposal');
    await f.db.organizationMembership.update({
      where: { id: f.memberships[1]! },
      data: { roleId: f.roles.get('VIEWER')! },
    });
    expect((await change(id, { revision: 0, status: 'DONE' }, 1)).status).toBe(
      403,
    );
    await expect(
      f.db.recordActivity.create({
        data: {
          organizationId: f.organizations[0]!,
          contactId: record.id,
          kind: 'NOTE',
          title: 'Not a task',
          priority: 'HIGH',
        },
      }),
    ).rejects.toThrow();
  });
});
