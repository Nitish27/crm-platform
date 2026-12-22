import { SettingsFixture } from './settings-fixture.js';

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
});
