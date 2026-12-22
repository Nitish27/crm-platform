import { leadScoreResultSchema } from '@crm/contracts';
import { SettingsFixture } from './settings-fixture.js';

describe('AI lead scoring', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  it('reports the workspace’s outcome counts and refuses to invent a score for a new workspace', async () => {
    const created = await f.mutate(
      0,
      f.path('leads'),
      { firstName: 'Avery' },
      'post',
    );
    expect(created.status).toBe(201);
    const path = f.path('leads/' + created.body.lead.id + '/score');
    await (
      await f.agent()
    )
      .get('/api/v1/' + path)
      .expect(200)
      .expect({ history: { converted: 0, disqualified: 0 } });
    const result = await f.mutate(0, path, { revision: 0 }, 'post');
    expect(result.status).toBe(409);
    expect(result.body.code).toBe('LEAD_SCORING_INSUFFICIENT_HISTORY');
  });

  it('uses workspace outcomes to score, explain and persist an open lead', async () => {
    const owner = await f.agent();
    const profile = {
      email: 'private-history@example.test',
      title: 'Operations lead',
      companyName: 'Historic company',
      source: 'Referral',
    };
    for (let index = 0; index < 5; index++) {
      const outcome = await f.mutate(
        0,
        f.path('leads'),
        {
          ...profile,
          firstName: 'Converted ' + index,
          status: 'QUALIFIED',
        },
        'post',
      );
      expect(outcome.status).toBe(201);
      const converted = await f.mutate(
        0,
        f.path('leads/' + outcome.body.lead.id + '/convert'),
        { revision: 0, company: { mode: 'none' } },
        'post',
      );
      expect(converted.status).toBe(200);
      const added = await f.mutate(
        0,
        f.path('leads'),
        { firstName: 'Disqualified ' + index },
        'post',
      );
      expect(added.status).toBe(201);
      const reason = await f.db.leadDisqualifyReason.findFirstOrThrow({
        where: { organizationId: f.organizations[0]!, name: 'Not a fit' },
      });
      const disqualified = await f.mutate(
        0,
        f.path('leads/' + added.body.lead.id),
        {
          revision: 0,
          status: 'DISQUALIFIED',
          disqualification: { reasonId: reason.id },
        },
      );
      expect(disqualified.status).toBe(200);
    }
    const otherWorkspace = f.organizations[1]!;
    const target = await f.mutate(
      0,
      f.path('leads'),
      { ...profile, firstName: 'Open lead' },
      'post',
    );
    expect(target.status).toBe(201);
    const id = target.body.lead.id as string;
    const record = f.path('leads/' + id);
    const scorePath = record + '/score';
    const foreignPath = f.path('leads/' + id + '/score', otherWorkspace);
    const score = (revision: number) =>
      f.mutate(0, scorePath, { revision }, 'post');

    const foreign = await f.agent(2);
    await foreign.get('/api/v1/' + scorePath).expect(404);
    await foreign.get('/api/v1/' + foreignPath).expect(404);
    expect(
      (await f.mutate(2, foreignPath, { revision: 0 }, 'post')).status,
    ).toBe(404);
    const foreignLead = await f.mutate(
      2,
      f.path('leads', otherWorkspace),
      { firstName: 'Foreign open lead' },
      'post',
    );
    await foreign
      .get(
        '/api/v1/' +
          f.path(
            'leads/' + foreignLead.body.lead.id + '/score',
            otherWorkspace,
          ),
      )
      .expect(200)
      .expect({ history: { converted: 0, disqualified: 0 } });

    await owner
      .post('/api/v1/' + scorePath)
      .send({ revision: 0 })
      .expect(403);
    const before = await f.db.lead.findUniqueOrThrow({ where: { id } });
    const responses = await Promise.all([score(0), score(0)]);
    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    const saved = leadScoreResultSchema.parse(responses[0]!.body).score;
    expect(responses[1]!.body.score).toEqual(saved);
    expect(saved.value).toBeGreaterThan(70);
    expect(saved.factors).toHaveLength(4);
    expect(
      saved.factors.every(
        (factor) => factor.present && factor.impact === 'HIGHER',
      ),
    ).toBe(true);
    expect(saved.history).toEqual({ converted: 5, disqualified: 5 });
    expect(responses[0]!.text).not.toContain(profile.email);
    expect(responses[0]!.text).not.toContain(profile.companyName);
    expect(await f.db.lead.findUnique({ where: { id } })).toEqual(before);
    expect(
      await f.db.auditLog.count({
        where: {
          organizationId: f.organizations[0]!,
          action: 'lead.scored',
          resourceId: id,
        },
      }),
    ).toBe(1);

    await f.db.organizationMembership.update({
      where: { id: f.memberships[1]! },
      data: { roleId: f.roles.get('VIEWER')! },
    });
    const viewer = await f.agent(1);
    await viewer.get('/api/v1/' + scorePath).expect(200);
    await viewer
      .get('/api/v1/' + record)
      .expect(200)
      .expect(({ body }) => expect(body.lead.score).toEqual(saved));
    expect((await f.mutate(1, scorePath, { revision: 0 }, 'post')).status).toBe(
      403,
    );

    const changed = await f.mutate(0, record, {
      revision: 0,
      email: '',
      title: '',
      companyName: '',
      source: '',
    });
    expect(changed.status).toBe(200);
    expect(changed.body.lead.score.leadRevision).toBe(0);
    expect(changed.body.lead.revision).toBe(1);
    expect((await score(0)).body.code).toBe('CRM_RECORD_CONFLICT');
    const recalculated = await score(1);
    expect(recalculated.status).toBe(200);
    const lower = leadScoreResultSchema.parse(recalculated.body).score;
    expect(lower.value).toBeLessThan(30);
    expect(lower.leadRevision).toBe(1);
    await owner
      .get('/api/v1/' + f.path('leads'))
      .query({ q: 'Open lead' })
      .expect(200)
      .expect(({ body }) => {
        expect(body.leads).toHaveLength(1);
        expect(body.leads[0].score).toEqual(lower);
      });

    expect(
      (
        await f.mutate(0, record, {
          revision: 1,
          status: 'DISQUALIFIED',
          disqualification: {
            reasonId: (
              await f.db.leadDisqualifyReason.findFirstOrThrow({
                where: {
                  organizationId: f.organizations[0]!,
                  name: 'No budget',
                },
              })
            ).id,
          },
        })
      ).status,
    ).toBe(200);
    expect((await score(2)).body.code).toBe('LEAD_SCORING_CLOSED');
    expect((await f.mutate(0, record, { revision: 2 }, 'delete')).status).toBe(
      200,
    );
    expect(
      await f.db.leadScore.findFirst({ where: { leadId: id } }),
    ).toBeNull();
  });
});
