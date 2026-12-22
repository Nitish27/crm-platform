import { SettingsFixture } from './settings-fixture.js';
import { LeadReopenRunner } from '../src/crm/lead-reopen.runner.js';

describe('leads inbox', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  const day = (offset: number) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  };
  async function lead(
    index = 0,
    body: Record<string, unknown> = {},
    organizationId = f.organizations[0]!,
  ) {
    const response = await f.mutate(
      index,
      f.path('leads', organizationId),
      { firstName: 'Morgan', lastName: 'Lee', ...body },
      'post',
    );
    expect(response.status).toBe(201);
    const { id, revision } = response.body.lead as {
      id: string;
      revision: number;
    };
    return { id, revision };
  }
  async function reason(name: string, organizationId = f.organizations[0]!) {
    return f.db.leadDisqualifyReason.findFirstOrThrow({
      where: { organizationId, name },
    });
  }

  it('seeds lead settings for a new workspace', async () => {
    const organizationId = f.organizations[0]!;
    const sources = await f.db.leadSource.findMany({
      where: { organizationId },
      orderBy: { position: 'asc' },
    });
    expect(sources.map((source) => [source.name, source.position])).toEqual([
      ['Website', 0],
      ['Referral', 1],
      ['Event', 2],
      ['Outbound', 3],
      ['Partner', 4],
      ['Paid ads', 5],
      ['Other', 6],
    ]);
    const reasons = await f.db.leadDisqualifyReason.findMany({
      where: { organizationId },
      orderBy: { position: 'asc' },
    });
    expect(
      reasons.map((reason) => [reason.name, reason.suggestReopenDays]),
    ).toEqual([
      ['Not a fit', null],
      ['No budget', null],
      ['Bad timing', 90],
      ['No response', 30],
      ['Chose a competitor', null],
      ['Duplicate', null],
      ['Spam or invalid', null],
    ]);
    const setting = await f.db.organizationSetting.findUniqueOrThrow({
      where: { organizationId },
    });
    expect(setting).toMatchObject({
      leadResponseMinutes: 60,
      leadSettingsRevision: 0,
    });
    const holders = await f.db.rolePermission.findMany({
      where: { organizationId, permission: { key: 'leads.configure' } },
      select: { role: { select: { key: true } } },
    });
    expect(holders.map((holder) => holder.role.key).sort()).toEqual([
      'ADMIN',
      'OWNER',
    ]);
  });

  it('requires a current reason to disqualify', async () => {
    const record = await lead();
    const path = f.path('leads/' + record.id);
    const missing = await f.mutate(0, path, {
      revision: 0,
      status: 'DISQUALIFIED',
    });
    expect(missing.status).toBe(400);
    const archived = await reason('Duplicate');
    await f.db.leadDisqualifyReason.update({
      where: { id: archived.id },
      data: { archivedAt: new Date() },
    });
    const stale = await f.mutate(0, path, {
      revision: 0,
      status: 'DISQUALIFIED',
      disqualification: { reasonId: archived.id },
    });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('LEAD_REASON_UNAVAILABLE');
    const foreign = await reason('No budget', f.organizations[1]!);
    expect(
      (
        await f.mutate(0, path, {
          revision: 0,
          status: 'DISQUALIFIED',
          disqualification: { reasonId: foreign.id },
        })
      ).body.code,
    ).toBe('LEAD_REASON_UNAVAILABLE');
    const timing = await reason('Bad timing');
    const past = await f.mutate(0, path, {
      revision: 0,
      status: 'DISQUALIFIED',
      disqualification: { reasonId: timing.id, reopenOn: day(-1) },
    });
    expect(past.status).toBe(400);
    const far = await f.mutate(0, path, {
      revision: 0,
      status: 'DISQUALIFIED',
      disqualification: { reasonId: timing.id, reopenOn: day(731) },
    });
    expect(far.status).toBe(400);
    const done = await f.mutate(0, path, {
      revision: 0,
      status: 'DISQUALIFIED',
      disqualification: {
        reasonId: timing.id,
        note: 'Budget opens next quarter.',
        reopenOn: day(30),
      },
    });
    expect(done.status).toBe(200);
    expect(done.body.lead).toMatchObject({
      status: 'DISQUALIFIED',
      revision: 1,
      reopenCount: 0,
      disqualification: {
        reason: { id: timing.id, name: 'Bad timing' },
        note: 'Budget opens next quarter.',
        reopenOn: day(30),
      },
    });
    expect(
      await f.db.auditLog.count({
        where: { resourceId: record.id, action: 'lead.status_changed' },
      }),
    ).toBe(1);
  });

  it('clears the disqualification when reopened by hand', async () => {
    const record = await lead();
    const path = f.path('leads/' + record.id);
    const noResponse = await reason('No response');
    await f.mutate(0, path, {
      revision: 0,
      status: 'DISQUALIFIED',
      disqualification: { reasonId: noResponse.id, reopenOn: day(30) },
    });
    const reopened = await f.mutate(0, path, { revision: 1, status: 'NEW' });
    expect(reopened.status).toBe(200);
    expect(reopened.body.lead).toMatchObject({
      status: 'NEW',
      disqualification: null,
      reopenCount: 0,
    });
    const row = await f.db.lead.findUniqueOrThrow({
      where: { id: record.id },
    });
    expect(row).toMatchObject({
      disqualifyReasonId: null,
      reopenOn: null,
      disqualifyNote: '',
    });
  });

  it('records every move in the history', async () => {
    const record = await lead();
    const path = f.path('leads/' + record.id);
    await f.mutate(0, path, { revision: 0, status: 'ATTEMPTING' });
    const notFit = await reason('Not a fit');
    await f.mutate(0, path, {
      revision: 1,
      status: 'DISQUALIFIED',
      disqualification: { reasonId: notFit.id },
    });
    const changes = await f.db.leadStatusChange.findMany({
      where: { organizationId: f.organizations[0]!, leadId: record.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(
      changes.map((change) => [
        change.fromStatus,
        change.toStatus,
        change.cause,
        change.actorMembershipId,
        change.actorName,
        change.reasonId,
      ]),
    ).toEqual([
      [null, 'NEW', 'CREATED', f.memberships[0], 'Settings tester', null],
      [
        'NEW',
        'ATTEMPTING',
        'MEMBER',
        f.memberships[0],
        'Settings tester',
        null,
      ],
      [
        'ATTEMPTING',
        'DISQUALIFIED',
        'MEMBER',
        f.memberships[0],
        'Settings tester',
        notFit.id,
      ],
    ]);
  });

  it('changes a batch all or nothing', async () => {
    const records = [await lead(), await lead(), await lead()];
    const statusPath = f.path('leads/status');
    const batch = (leads: { id: string; revision: number }[]) =>
      f.mutate(0, statusPath, { leads, status: 'CONNECTED' }, 'post');
    const unchanged = async () =>
      (
        await f.db.lead.findMany({
          where: { id: { in: records.map((record) => record.id) } },
        })
      ).every((row) => row.status === 'NEW' && row.revision === 0);
    await f.db.lead.update({
      where: { id: records[2]!.id },
      data: { status: 'CONVERTED', convertedAt: new Date() },
    });
    const converted = await batch(records);
    expect(converted.status).toBe(409);
    expect(converted.body.code).toBe('LEAD_ALREADY_CONVERTED');
    await f.db.lead.update({
      where: { id: records[2]!.id },
      data: { status: 'NEW', convertedAt: null },
    });
    expect(await unchanged()).toBe(true);
    const stale = await batch([
      records[0]!,
      records[1]!,
      { ...records[2]!, revision: 4 },
    ]);
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('CRM_RECORD_CONFLICT');
    expect(await unchanged()).toBe(true);
    const foreign = await lead(2, {}, f.organizations[1]!);
    const elsewhere = await batch([records[0]!, records[1]!, foreign]);
    expect(elsewhere.status).toBe(404);
    expect(await unchanged()).toBe(true);
    const done = await batch(records);
    expect(done.status).toBe(200);
    expect(done.body).toEqual({ updated: 3 });
    const rows = await f.db.lead.findMany({
      where: { id: { in: records.map((record) => record.id) } },
    });
    expect(rows.map((row) => [row.status, row.revision])).toEqual([
      ['CONNECTED', 1],
      ['CONNECTED', 1],
      ['CONNECTED', 1],
    ]);
    const again = await batch(
      records.map((record) => ({ id: record.id, revision: 1 })),
    );
    expect(again.body).toEqual({ updated: 0 });
    const empty = await f.mutate(0, statusPath, { leads: [] }, 'post');
    expect(empty.status).toBe(400);
  });

  it('lets only open statuses be created', async () => {
    const response = await f.mutate(
      0,
      f.path('leads'),
      { firstName: 'Morgan', status: 'DISQUALIFIED' },
      'post',
    );
    expect(response.status).toBe(400);
    const record = await lead(0, { status: 'CONNECTED' });
    const change = await f.db.leadStatusChange.findFirstOrThrow({
      where: { leadId: record.id },
    });
    expect(change).toMatchObject({
      fromStatus: null,
      toStatus: 'CONNECTED',
      cause: 'CREATED',
    });
  });

  const minutesAgo = (minutes: number) =>
    new Date(Date.now() - minutes * 60_000).toISOString();
  async function logCall(
    index: number,
    leadId: string,
    outcome: string,
    occurredAt = minutesAgo(1),
  ) {
    const response = await f.mutate(
      index,
      f.path('activities'),
      {
        kind: 'CALL',
        record: { kind: 'lead', id: leadId },
        title: 'Intro call',
        occurredAt,
        outcome,
        direction: 'OUTBOUND',
      },
      'post',
    );
    expect(response.status).toBe(201);
    return response.body.activity as { id: string; revision: number };
  }
  const leadRow = (id: string) =>
    f.db.lead.findUniqueOrThrow({ where: { id } });

  it('advances a lead from logged calls', async () => {
    const record = await lead();
    const call = await logCall(0, record.id, 'NO_ANSWER');
    expect(await leadRow(record.id)).toMatchObject({
      status: 'ATTEMPTING',
      revision: 1,
    });
    const change = await f.db.leadStatusChange.findFirstOrThrow({
      where: { leadId: record.id, cause: 'ACTIVITY' },
    });
    expect(change).toMatchObject({
      fromStatus: 'NEW',
      toStatus: 'ATTEMPTING',
      activityId: call.id,
      actorMembershipId: f.memberships[0],
    });
    const edited = await f.mutate(0, f.path('activities/' + call.id), {
      kind: 'CALL',
      revision: call.revision,
      outcome: 'CONNECTED',
    });
    expect(edited.status).toBe(200);
    expect(await leadRow(record.id)).toMatchObject({
      status: 'CONNECTED',
      revision: 2,
    });
    await logCall(0, record.id, 'NO_ANSWER');
    expect(await leadRow(record.id)).toMatchObject({
      status: 'CONNECTED',
      revision: 2,
    });
  });

  it('leaves the status to members without lead updates', async () => {
    await f.db.rolePermission.deleteMany({
      where: {
        roleId: f.roles.get('MEMBER')!,
        permission: { key: 'leads.update' },
      },
    });
    const record = await lead();
    await logCall(1, record.id, 'CONNECTED');
    const row = await leadRow(record.id);
    expect(row).toMatchObject({ status: 'NEW', revision: 0 });
    expect(row.firstTouchAt).not.toBeNull();
  });

  it('never dates first touch before the lead', async () => {
    const record = await lead();
    await logCall(0, record.id, 'CONNECTED', minutesAgo(24 * 60));
    const row = await leadRow(record.id);
    expect(row.firstTouchAt?.toISOString()).toBe(row.createdAt.toISOString());
  });

  it('recomputes first touch when a call is deleted', async () => {
    const record = await lead();
    await f.db.lead.update({
      where: { id: record.id },
      data: { createdAt: new Date(minutesAgo(24 * 60)) },
    });
    const earlier = await logCall(0, record.id, 'NO_ANSWER', minutesAgo(180));
    const later = await logCall(0, record.id, 'NO_ANSWER', minutesAgo(60));
    const occurred = async (activity: { id: string }) =>
      (
        await f.db.recordActivity.findUniqueOrThrow({
          where: { id: activity.id },
        })
      ).occurredAt.toISOString();
    expect((await leadRow(record.id)).firstTouchAt?.toISOString()).toBe(
      await occurred(earlier),
    );
    const remove = (activity: { id: string; revision: number }) =>
      f.mutate(
        0,
        f.path('activities/' + activity.id),
        { revision: activity.revision },
        'delete',
      );
    const laterAt = await occurred(later);
    expect((await remove(earlier)).status).toBe(200);
    expect((await leadRow(record.id)).firstTouchAt?.toISOString()).toBe(
      laterAt,
    );
    expect((await remove(later)).status).toBe(200);
    expect((await leadRow(record.id)).firstTouchAt).toBeNull();
  });

  type Settings = {
    revision: number;
    responseTargetMinutes: number;
    sources: { id: string; name: string; archived: boolean }[];
    reasons: {
      id: string;
      name: string;
      suggestReopenDays: number | null;
      archived: boolean;
    }[];
  };
  async function readSettings(index = 0, organizationId = f.organizations[0]!) {
    const agent = await f.agent(index);
    return agent.get('/api/v1/' + f.path('lead-settings', organizationId));
  }
  const saveSettings = (index: number, body: object) =>
    f.mutate(index, f.path('lead-settings'), body, 'put');

  it('lets only owners and admins change lead settings', async () => {
    const read = await readSettings(1);
    expect(read.status).toBe(200);
    const settings = read.body as Settings;
    expect(settings).toMatchObject({ revision: 0, responseTargetMinutes: 60 });
    expect(settings.sources).toHaveLength(7);
    expect(settings.reasons[2]).toMatchObject({
      name: 'Bad timing',
      suggestReopenDays: 90,
      archived: false,
    });
    const change = { ...settings, responseTargetMinutes: 30 };
    expect((await saveSettings(1, change)).status).toBe(403);
    await f.db.organizationMembership.update({
      where: { id: f.memberships[1]! },
      data: { roleId: f.roles.get('ADMIN')! },
    });
    const saved = await saveSettings(1, change);
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({
      revision: 1,
      responseTargetMinutes: 30,
    });
    expect(
      await f.db.auditLog.count({
        where: {
          organizationId: f.organizations[0]!,
          action: 'lead_settings.updated',
        },
      }),
    ).toBe(1);
  });

  it('normalizes and renames sources regardless of case', async () => {
    const record = await lead(0, { source: 'website' });
    expect((await leadRow(record.id)).source).toBe('Website');
    const kept = await lead(0, { source: 'Trade show' });
    expect((await leadRow(kept.id)).source).toBe('Trade show');
    await f.db.lead.create({
      data: {
        organizationId: f.organizations[0]!,
        firstName: 'Legacy',
        source: ' WEBSITE ',
      },
    });
    const settings = (await readSettings()).body as Settings;
    const saved = await saveSettings(0, {
      ...settings,
      sources: settings.sources.map((source) =>
        source.name === 'Website' ? { ...source, name: 'Web site' } : source,
      ),
    });
    expect(saved.status).toBe(200);
    expect((await leadRow(record.id)).source).toBe('Web site');
    expect(
      await f.db.lead.count({
        where: { organizationId: f.organizations[0]!, source: 'Web site' },
      }),
    ).toBe(2);
    expect((await leadRow(kept.id)).source).toBe('Trade show');
    const archived = (saved.body as Settings).sources.map((source) => ({
      ...source,
      archived: source.name === 'Web site',
    }));
    const hidden = await saveSettings(0, {
      ...(saved.body as Settings),
      sources: archived,
    });
    expect(hidden.status).toBe(200);
    expect(
      (hidden.body as Settings).sources.find(
        (source) => source.name === 'Web site',
      ),
    ).toMatchObject({ archived: true });
    expect((await leadRow(record.id)).source).toBe('Web site');
  });

  it('refuses removing a choice or reusing a name', async () => {
    const settings = (await readSettings()).body as Settings;
    const removed = await saveSettings(0, {
      ...settings,
      reasons: settings.reasons.slice(1),
    });
    expect(removed.status).toBe(409);
    expect(removed.body.code).toBe('LEAD_SETTINGS_IN_USE');
    const reused = await saveSettings(0, {
      ...settings,
      sources: [...settings.sources, { name: 'event', archived: false }],
    });
    expect(reused.status).toBe(400);
    const unknown = await saveSettings(0, {
      ...settings,
      sources: [
        ...settings.sources,
        {
          id: '00000000-0000-4000-8000-000000000000',
          name: 'Ghost',
          archived: false,
        },
      ],
    });
    expect(unknown.status).toBe(404);
    const added = await saveSettings(0, {
      ...settings,
      sources: [{ name: 'Webinar', archived: false }, ...settings.sources],
      reasons: [
        ...settings.reasons,
        { name: 'Moved on', suggestReopenDays: 180, archived: false },
      ],
    });
    expect(added.status).toBe(200);
    expect((added.body as Settings).sources[0]).toMatchObject({
      name: 'Webinar',
      archived: false,
    });
    expect((added.body as Settings).reasons.at(-1)).toMatchObject({
      name: 'Moved on',
      suggestReopenDays: 180,
    });
  });

  it('refuses a stale settings revision', async () => {
    const settings = (await readSettings()).body as Settings;
    expect((await saveSettings(0, settings)).status).toBe(200);
    const stale = await saveSettings(0, {
      ...settings,
      responseTargetMinutes: 240,
    });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('LEAD_SETTINGS_CONFLICT');
  });

  it("hides another workspace's settings", async () => {
    expect((await readSettings(0, f.organizations[1]!)).status).toBe(404);
    const settings = (await readSettings()).body as Settings;
    const foreign = await f.mutate(
      0,
      f.path('lead-settings', f.organizations[1]!),
      settings,
      'put',
    );
    expect(foreign.status).toBe(404);
  });

  async function list(
    query: Record<string, string | number>,
    index = 0,
  ): Promise<{
    leads: { id: string; lastTouch: unknown; nextTask: unknown }[];
    nextCursor: string | null;
    today: string;
    responseTargetMinutes: number;
  }> {
    const response = await (
      await f.agent(index)
    )
      .get('/api/v1/' + f.path('leads'))
      .query(query);
    expect(response.status).toBe(200);
    return response.body;
  }
  const ids = async (query: Record<string, string>) =>
    (await list(query)).leads.map((row) => row.id).sort();
  const sorted = (...values: string[]) => [...values].sort();
  async function task(leadId: string, dueDate: string | null) {
    return f.db.recordActivity.create({
      data: {
        organizationId: f.organizations[0]!,
        leadId,
        kind: 'TASK',
        title: 'Follow up',
        dueDate: dueDate ? new Date(dueDate + 'T00:00:00.000Z') : null,
      },
    });
  }

  it('filters by view and queue', async () => {
    const fresh = await lead();
    const waiting = await lead();
    const attempted = await lead();
    const unassigned = await lead();
    const closed = await lead();
    await f.db.lead.update({
      where: { id: waiting.id },
      data: {
        createdAt: new Date(minutesAgo(120)),
        statusChangedAt: new Date(minutesAgo(120)),
      },
    });
    await f.db.lead.update({
      where: { id: attempted.id },
      data: { status: 'ATTEMPTING', ownerMembershipId: f.memberships[1]! },
    });
    await f.db.lead.update({
      where: { id: unassigned.id },
      data: { status: 'CONNECTED', ownerMembershipId: null },
    });
    await task(unassigned.id, day(0));
    await f.db.lead.update({
      where: { id: closed.id },
      data: { status: 'DISQUALIFIED' },
    });
    expect(await ids({ view: 'mine' })).toEqual(sorted(fresh.id, waiting.id));
    expect(await ids({ view: 'unassigned' })).toEqual([unassigned.id]);
    expect(await ids({ view: 'open' })).toEqual(
      sorted(fresh.id, waiting.id, attempted.id, unassigned.id),
    );
    expect(await ids({ view: 'closed' })).toEqual([closed.id]);
    expect(await ids({ view: 'all' })).toHaveLength(5);
    expect(await ids({ view: 'all', queue: 'first_touch' })).toEqual(
      sorted(fresh.id, waiting.id),
    );
    expect(await ids({ view: 'all', queue: 'over_target' })).toEqual([
      waiting.id,
    ]);
    expect(await ids({ view: 'all', queue: 'no_next_step' })).toEqual([
      attempted.id,
    ]);
    expect(await ids({ view: 'all', queue: 'follow_up_due' })).toEqual([
      unassigned.id,
    ]);
    expect(await ids({ view: 'mine', queue: 'no_next_step' })).toEqual([]);
    const attention = await list({ view: 'open', sort: 'attention' });
    expect(attention.leads.map((row) => row.id)).toEqual([
      waiting.id,
      fresh.id,
      attempted.id,
      unassigned.id,
    ]);
    expect(attention.responseTargetMinutes).toBe(60);
  });

  it('counts follow-ups due by the workspace day', async () => {
    await f.db.organizationSetting.update({
      where: { organizationId: f.organizations[0]! },
      data: { timeZone: 'Asia/Kolkata' },
    });
    const { today } = await list({ view: 'all' });
    const kolkata = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
    }).format(new Date());
    expect(today).toBe(kolkata);
    const due = await lead();
    const later = await lead();
    await f.db.lead.updateMany({
      where: { id: { in: [due.id, later.id] } },
      data: { status: 'CONNECTED' },
    });
    await task(due.id, today);
    const tomorrow = new Date(today + 'T00:00:00.000Z');
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    await task(later.id, tomorrow.toISOString().slice(0, 10));
    const counts = await (
      await f.agent()
    )
      .get('/api/v1/' + f.path('leads/counts'))
      .query({ view: 'all' });
    expect(counts.status).toBe(200);
    expect(counts.body).toEqual({
      views: { mine: 2, unassigned: 0, open: 2, closed: 0 },
      queues: {
        first_touch: 0,
        over_target: 0,
        no_next_step: 0,
        follow_up_due: 1,
      },
      statuses: { NEW: 0, ATTEMPTING: 0, CONNECTED: 2, QUALIFIED: 0 },
    });
  });

  it('pages through equal timestamps without repeats', async () => {
    const created = [];
    for (let index = 0; index < 5; index++) created.push(await lead());
    await f.db.lead.updateMany({
      where: { organizationId: f.organizations[0]! },
      data: { statusChangedAt: new Date('2026-12-01T10:00:00.000Z') },
    });
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 3; page++) {
      const result: Awaited<ReturnType<typeof list>> = await list({
        view: 'all',
        sort: 'attention',
        limit: 2,
        ...(cursor ? { cursor } : {}),
      });
      seen.push(...result.leads.map((row) => row.id));
      cursor = result.nextCursor;
    }
    expect(cursor).toBeNull();
    expect(seen).toEqual(created.map((record) => record.id).sort());
  });

  it('shows the last touch and next task only with activity access', async () => {
    const record = await lead();
    await logCall(0, record.id, 'NO_ANSWER');
    await task(record.id, day(2));
    await task(record.id, day(1));
    const [owner] = (await list({ view: 'all' })).leads;
    expect(owner).toMatchObject({
      lastTouch: { kind: 'CALL', outcome: 'NO_ANSWER', direction: 'OUTBOUND' },
      nextTask: { title: 'Follow up', dueDate: day(1) },
    });
    await f.db.rolePermission.deleteMany({
      where: {
        roleId: f.roles.get('MEMBER')!,
        permission: { key: 'activities.read' },
      },
    });
    const [member] = (await list({ view: 'all' }, 1)).leads;
    expect(member).toMatchObject({ lastTouch: null, nextTask: null });
  });

  it('matches duplicates by email, phone or name and company', async () => {
    const byEmail = await lead(0, { email: 'dana@example.test' });
    const byPhone = await lead(0, { phone: '+1 (555) 010-2030' });
    const byName = await lead(0, {
      firstName: 'Dana',
      lastName: 'Wells',
      companyName: 'Acme',
    });
    const converted = await lead(0, { email: 'gone@example.test' });
    await f.db.lead.update({
      where: { id: converted.id },
      data: { status: 'CONVERTED', convertedAt: new Date() },
    });
    await lead(2, { email: 'dana@example.test' }, f.organizations[1]!);
    const contact = await f.mutate(
      0,
      f.path('contacts'),
      { firstName: 'Dana', email: 'dana@example.test' },
      'post',
    );
    expect(contact.status).toBe(201);
    const matches = async (query: Record<string, string>, index = 0) => {
      const response = await (
        await f.agent(index)
      )
        .get('/api/v1/' + f.path('leads/matches'))
        .query(query);
      expect(response.status).toBe(200);
      return response.body as {
        leads: { id: string; name: string; status: string }[];
        contacts: { id: string; name: string }[];
      };
    };
    const email = await matches({ email: 'DANA@example.test' });
    expect(email.leads.map((row) => row.id)).toEqual([byEmail.id]);
    expect(email.contacts.map((row) => row.id)).toEqual([
      contact.body.contact.id,
    ]);
    expect(
      (await matches({ phone: '1 555 010 2030' })).leads.map((row) => row.id),
    ).toEqual([byPhone.id]);
    expect((await matches({ phone: '010-2030' })).leads).toEqual([]);
    expect(
      (
        await matches({
          firstName: 'dana',
          lastName: 'WELLS',
          companyName: 'acme',
        })
      ).leads.map((row) => row.id),
    ).toEqual([byName.id]);
    expect((await matches({ email: 'gone@example.test' })).leads).toEqual([]);
    expect(
      (await matches({ email: 'dana@example.test', excludeLeadId: byEmail.id }))
        .leads,
    ).toEqual([]);
    await f.db.rolePermission.deleteMany({
      where: {
        roleId: f.roles.get('MEMBER')!,
        permission: { key: 'contacts.read' },
      },
    });
    const member = await matches({ email: 'dana@example.test' }, 1);
    expect(member.leads.map((row) => row.id)).toEqual([byEmail.id]);
    expect(member.contacts).toEqual([]);
  });

  it("lists a lead's status history newest first", async () => {
    const record = await lead();
    const path = f.path('leads/' + record.id);
    await f.mutate(0, path, { revision: 0, status: 'ATTEMPTING' });
    await f.mutate(0, path, { revision: 1, status: 'CONNECTED' });
    const history = await (
      await f.agent()
    ).get('/api/v1/' + f.path(`leads/${record.id}/history`));
    expect(history.status).toBe(200);
    expect(
      history.body.changes.map(
        (change: {
          from: string;
          to: string;
          cause: string;
          actorName: string;
        }) => [change.from, change.to, change.cause, change.actorName],
      ),
    ).toEqual([
      ['ATTEMPTING', 'CONNECTED', 'MEMBER', 'Settings tester'],
      ['NEW', 'ATTEMPTING', 'MEMBER', 'Settings tester'],
      [null, 'NEW', 'CREATED', 'Settings tester'],
    ]);
    const other = await (
      await f.agent(2)
    ).get(
      '/api/v1/' + f.path(`leads/${record.id}/history`, f.organizations[1]!),
    );
    expect(other.status).toBe(404);
  });

  async function disqualify(
    record: { id: string; revision: number },
    reopenOn: string | null,
    index = 0,
    organizationId = f.organizations[0]!,
  ) {
    const noResponse = await reason('No response', organizationId);
    const response = await f.mutate(
      index,
      f.path('leads/' + record.id, organizationId),
      {
        revision: record.revision,
        status: 'DISQUALIFIED',
        disqualification: { reasonId: noResponse.id, reopenOn },
      },
    );
    expect(response.status).toBe(200);
    return response.body.lead as { id: string; revision: number };
  }
  const reopenRunner = () => f.app.get(LeadReopenRunner);
  const tasksFor = (leadId: string) =>
    f.db.recordActivity.findMany({ where: { leadId, kind: 'TASK' } });

  it('reopens due leads with a task for the owner', async () => {
    const record = await disqualify(await lead(), day(0));
    await reopenRunner().flush();
    expect(await leadRow(record.id)).toMatchObject({
      status: 'NEW',
      reopenCount: 1,
      reopenOn: null,
      disqualifyReasonId: null,
      ownerMembershipId: f.memberships[0],
    });
    const change = await f.db.leadStatusChange.findFirstOrThrow({
      where: { leadId: record.id, cause: 'REOPEN' },
    });
    expect(change).toMatchObject({
      fromStatus: 'DISQUALIFIED',
      toStatus: 'NEW',
      actorMembershipId: f.memberships[0],
    });
    const tasks = await tasksFor(record.id);
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      title: 'Reconnect with Morgan Lee',
      source: 'AUTOMATION',
      completedAt: null,
      assigneeMembershipId: f.memberships[0],
    });
    expect(tasks[0]!.dueDate?.toISOString().slice(0, 10)).toBe(day(0));
  });

  it("reopens on the workspace's local date", async () => {
    await f.db.organizationSetting.update({
      where: { organizationId: f.organizations[0]! },
      data: { timeZone: 'Asia/Kolkata' },
    });
    const now = new Date(day(0) + 'T20:00:00.000Z');
    const record = await lead();
    await f.db.lead.update({
      where: { id: record.id },
      data: {
        status: 'DISQUALIFIED',
        disqualifyReasonId: (await reason('No response')).id,
        reopenOn: new Date(day(1) + 'T00:00:00.000Z'),
      },
    });
    await reopenRunner().flush(new Date(day(0) + 'T10:00:00.000Z'));
    expect((await leadRow(record.id)).status).toBe('DISQUALIFIED');
    await reopenRunner().flush(now);
    expect((await leadRow(record.id)).status).toBe('NEW');
    const [reconnect] = await tasksFor(record.id);
    expect(reconnect!.dueDate?.toISOString().slice(0, 10)).toBe(day(1));
  });

  it('leaves leads that changed or are not due', async () => {
    const later = await disqualify(await lead(), day(1));
    const reopened = await disqualify(await lead(), day(0));
    expect(
      (
        await f.mutate(0, f.path('leads/' + reopened.id), {
          revision: reopened.revision,
          status: 'NEW',
        })
      ).status,
    ).toBe(200);
    const suspended = await disqualify(
      await lead(2, {}, f.organizations[1]!),
      day(0),
      2,
      f.organizations[1]!,
    );
    await f.db.organization.update({
      where: { id: f.organizations[1]! },
      data: { suspendedAt: new Date() },
    });
    await reopenRunner().flush();
    expect(await leadRow(later.id)).toMatchObject({
      status: 'DISQUALIFIED',
      reopenCount: 0,
    });
    expect(await leadRow(reopened.id)).toMatchObject({
      status: 'NEW',
      reopenCount: 0,
    });
    expect(await tasksFor(reopened.id)).toEqual([]);
    expect((await leadRow(suspended.id)).status).toBe('DISQUALIFIED');
    expect(await tasksFor(suspended.id)).toEqual([]);
    await f.db.organization.update({
      where: { id: f.organizations[1]! },
      data: { suspendedAt: null },
    });
  });

  it('asks the owner to decide on the third reopen', async () => {
    const record = await disqualify(await lead(), day(0));
    await f.db.lead.update({
      where: { id: record.id },
      data: { reopenCount: 2 },
    });
    await reopenRunner().flush();
    expect(await leadRow(record.id)).toMatchObject({
      status: 'DISQUALIFIED',
      reopenOn: null,
      reopenCount: 2,
      revision: record.revision,
    });
    const tasks = await tasksFor(record.id);
    expect(tasks.map((task) => task.title)).toEqual([
      'Decide whether to keep Morgan Lee',
    ]);
  });

  it('does not reopen twice', async () => {
    const record = await disqualify(await lead(), day(0));
    await reopenRunner().flush();
    expect(await reopenRunner().flush()).toBe(0);
    expect(await tasksFor(record.id)).toHaveLength(1);
    expect((await leadRow(record.id)).reopenCount).toBe(1);
  });

  it('keeps the author name on status history after removal', async () => {
    const record = await lead(1);
    await f.mutate(1, f.path('leads/' + record.id), {
      revision: 0,
      status: 'ATTEMPTING',
    });
    const removed = await f.mutate(
      0,
      f.path('members/' + f.memberships[1]),
      {},
      'delete',
    );
    expect(removed.status).toBe(200);
    const changes = await f.db.leadStatusChange.findMany({
      where: { leadId: record.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(
      changes.map((change) => [change.actorMembershipId, change.actorName]),
    ).toEqual([
      [null, 'Settings tester'],
      [null, 'Settings tester'],
    ]);
    const history = await (
      await f.agent()
    ).get('/api/v1/' + f.path(`leads/${record.id}/history`));
    expect(history.body.changes[0]).toMatchObject({
      to: 'ATTEMPTING',
      actorName: 'Settings tester',
    });
  });
});
