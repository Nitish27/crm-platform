import { SettingsFixture } from './settings-fixture.js';

describe('leads inbox', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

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
});
