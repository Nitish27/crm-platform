import { SettingsFixture } from './settings-fixture.js';
import { WorkflowRunner } from '../src/workflows/workflow-runner.js';

describe('workspace workflows', () => {
  const f = new SettingsFixture();
  beforeAll(() => f.start());
  beforeEach(() => f.seed());
  afterEach(() => f.cleanup());
  afterAll(() => f.close());

  const rule = (extra: object = {}) => ({
    name: 'Qualify inbound leads',
    definition: {
      trigger: { kind: 'LEAD_STATUS_CHANGED', status: 'QUALIFIED' },
      actions: [{ kind: 'CREATE_TASK', title: 'Call this lead', dueInDays: 1 }],
      delayMinutes: 0,
      requireApproval: false,
      ...extra,
    },
  });
  async function createRule(input: object) {
    const result = await f.mutate(0, f.path('workflows'), input, 'post');
    expect(result.status).toBe(201);
    return result.body.workflow.id as string;
  }
  async function activate(id: string) {
    const result = await f.mutate(0, f.path('workflows/' + id + '/state'), {
      revision: 0,
      enabled: true,
    });
    expect(result.status).toBe(200);
  }
  async function addLead() {
    const response = await f.mutate(
      1,
      f.path('leads'),
      { firstName: 'Taylor' },
      'post',
    );
    expect(response.status).toBe(201);
    return response.body.lead.id as string;
  }
  async function recentRuns(id: string) {
    const agent = await f.agent();
    return agent
      .get('/api/v1/' + f.path('workflows/' + id + '/runs'))
      .expect(200);
  }
  async function waitForRun(id: string, status: string) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const list = await recentRuns(id);
      const run = (list.body.runs as { id: string; status: string }[]).find(
        (item) => item.status === status,
      );
      if (run) return run;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('Workflow did not reach ' + status);
  }

  it('enqueues only matching status changes and executes assignment and task once', async () => {
    const id = await createRule(
      rule({
        actions: [
          { kind: 'ASSIGN_LEAD', membershipId: f.memberships[0] },
          { kind: 'CREATE_TASK', title: 'Call assigned lead', dueInDays: 1 },
        ],
      }),
    );
    await activate(id);
    const lead = await addLead();
    const path = f.path('leads/' + lead);
    expect(
      (await f.mutate(1, path, { status: 'ATTEMPTING', revision: 0 })).status,
    ).toBe(200);
    expect((await recentRuns(id)).body.runs).toEqual([]);
    expect(
      (await f.mutate(1, path, { status: 'QUALIFIED', revision: 1 })).status,
    ).toBe(200);
    await waitForRun(id, 'SUCCEEDED');
    expect(await f.db.lead.findUnique({ where: { id: lead } })).toMatchObject({
      ownerMembershipId: f.memberships[0],
      revision: 3,
    });
    expect(
      (await f.mutate(1, path, { status: 'QUALIFIED', revision: 3 })).status,
    ).toBe(200);
    expect((await recentRuns(id)).body.runs).toHaveLength(1);
    expect(
      await f.db.recordActivity.findMany({ where: { leadId: lead } }),
    ).toMatchObject([
      {
        title: 'Call assigned lead',
        kind: 'TASK',
        assigneeMembershipId: f.memberships[0],
      },
    ]);
  });

  it('holds a scheduled task for approval and rejects cross-workspace and member writes', async () => {
    const lead = await addLead();
    const id = await createRule(
      rule({
        trigger: {
          kind: 'SCHEDULED',
          leadId: lead,
          at: new Date(Date.now() + 2500).toISOString(),
          status: null,
        },
        requireApproval: true,
      }),
    );
    expect(
      (await f.mutate(1, f.path('workflows'), rule(), 'post')).status,
    ).toBe(403);
    const outsider = await f.agent(2);
    await outsider
      .get('/api/v1/' + f.path('workflows/' + id + '/runs'))
      .expect(404);
    await activate(id);
    const run = await waitForRun(id, 'AWAITING_APPROVAL');
    expect(await f.db.recordActivity.count({ where: { leadId: lead } })).toBe(
      0,
    );
    const path = f.path('workflows/' + id + '/runs/' + run.id + '/approve');
    expect((await f.mutate(1, path, {}, 'post')).status).toBe(403);
    expect((await f.mutate(0, path, {}, 'post')).status).toBe(201);
    await waitForRun(id, 'SUCCEEDED');
    expect(await f.db.recordActivity.count({ where: { leadId: lead } })).toBe(
      1,
    );
    expect((await f.mutate(0, path, {}, 'post')).status).toBe(409);
  });

  it('cancels delayed work on pause and rechecks delegated permissions before executing', async () => {
    const input = rule({
      trigger: { kind: 'LEAD_CREATED', status: 'NEW' },
      delayMinutes: 10,
    });
    const id = await createRule(input);
    await activate(id);
    const firstLead = await addLead();
    const first = await waitForRun(id, 'QUEUED');
    const state = f.path('workflows/' + id + '/state');
    expect(
      (await f.mutate(0, state, { revision: 1, enabled: false })).status,
    ).toBe(200);
    expect((await waitForRun(id, 'CANCELLED')).id).toBe(first.id);
    expect(
      await f.db.recordActivity.count({ where: { leadId: firstLead } }),
    ).toBe(0);
    expect(
      (await f.mutate(0, state, { revision: 1, enabled: true })).status,
    ).toBe(409);
    expect(
      (await f.mutate(0, state, { revision: 2, enabled: true })).status,
    ).toBe(200);
    const secondLead = await addLead();
    const second = await waitForRun(id, 'QUEUED');
    const grant = await f.db.permission.findUniqueOrThrow({
      where: { key: 'activities.write' },
    });
    await f.db.rolePermission.deleteMany({
      where: {
        organizationId: f.organizations[0]!,
        roleId: f.roles.get('OWNER')!,
        permissionId: grant.id,
      },
    });
    await f.db.workflowRun.update({
      where: { id: second.id },
      data: { availableAt: new Date() },
    });
    await f.app.get(WorkflowRunner).flush();
    await waitForRun(id, 'FAILED');
    expect(
      await f.db.workflowRun.findUnique({ where: { id: second.id } }),
    ).toMatchObject({ error: 'ACCESS_CHANGED' });
    expect(
      await f.db.recordActivity.count({ where: { leadId: secondLead } }),
    ).toBe(0);
  });

  it('rolls back earlier actions on failure and retries with bounds and an audited manual retry', async () => {
    const id = await createRule(
      rule({
        actions: [
          { kind: 'ASSIGN_LEAD', membershipId: f.memberships[0] },
          {
            kind: 'CREATE_TASK',
            title: 'Workflow retry test fixture',
            dueInDays: 0,
          },
        ],
        delayMinutes: 5,
      }),
    );
    await activate(id);
    const lead = await addLead();
    expect(
      (
        await f.mutate(1, f.path('leads/' + lead), {
          status: 'QUALIFIED',
          revision: 0,
        })
      ).status,
    ).toBe(200);
    const { id: runId } = await waitForRun(id, 'QUEUED');
    await f.db.$executeRaw`
      CREATE FUNCTION crm_workflow_test_failure() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Workflow retry test'; END;
      $$
    `;
    try {
      await f.db.$executeRaw`
        CREATE TRIGGER crm_workflow_test_failure BEFORE INSERT ON "RecordActivity"
        FOR EACH ROW WHEN (NEW."title" = 'Workflow retry test fixture')
        EXECUTE FUNCTION crm_workflow_test_failure()
      `;
      for (const attempt of [1, 2, 3]) {
        await f.db.workflowRun.update({
          where: { id: runId },
          data: { availableAt: new Date() },
        });
        for (let pass = 0; pass < 10; pass++) {
          await f.app.get(WorkflowRunner).flush();
          if (
            (await f.db.workflowRun.findUniqueOrThrow({ where: { id: runId } }))
              .attempts === attempt
          )
            break;
        }
        expect(
          await f.db.workflowRun.findUnique({ where: { id: runId } }),
        ).toMatchObject({
          attempts: attempt,
          status: attempt === 3 ? 'FAILED' : 'QUEUED',
        });
        expect(
          await f.db.lead.findUnique({ where: { id: lead } }),
        ).toMatchObject({
          ownerMembershipId: f.memberships[1],
          revision: 1,
        });
      }
      expect(await f.db.recordActivity.count({ where: { leadId: lead } })).toBe(
        0,
      );
    } finally {
      await f.db
        .$executeRaw`DROP TRIGGER IF EXISTS crm_workflow_test_failure ON "RecordActivity"`;
      await f.db.$executeRaw`DROP FUNCTION crm_workflow_test_failure()`;
    }
    expect(
      (
        await f.mutate(
          0,
          f.path(`workflows/${id}/runs/${runId}/retry`),
          {},
          'post',
        )
      ).status,
    ).toBe(201);
    await waitForRun(id, 'SUCCEEDED');
    expect(await f.db.recordActivity.count({ where: { leadId: lead } })).toBe(
      1,
    );
    expect(
      await f.db.auditLog.count({
        where: {
          organizationId: f.organizations[0]!,
          action: 'workflow.retried',
        },
      }),
    ).toBe(1);
  });

  it('triggers a deal follow-up only on matching moves and validates foreign selections', async () => {
    const foreign = await f.mutate(
      0,
      f.path('workflows'),
      rule({
        actions: [{ kind: 'ASSIGN_LEAD', membershipId: f.memberships[2] }],
      }),
      'post',
    );
    expect(foreign.status).toBe(404);
    const id = await createRule(
      rule({
        trigger: { kind: 'DEAL_MOVED', stageKind: 'WON' },
        actions: [
          {
            kind: 'CREATE_TASK',
            title: 'Start customer onboarding',
            dueInDays: 0,
          },
        ],
      }),
    );
    await activate(id);
    const stages = await f.db.salesStage.findMany({
      where: { organizationId: f.organizations[0]! },
    });
    const open = stages.find(({ kind }) => kind === 'OPEN')!;
    const won = stages.find(({ kind }) => kind === 'WON')!;
    const deal = await f.mutate(
      0,
      f.path('deals'),
      {
        name: 'New customer',
        pipelineId: open.pipelineId,
        stageId: open.id,
      },
      'post',
    );
    expect(deal.status).toBe(201);
    expect((await recentRuns(id)).body.runs).toHaveLength(0);
    const dealId = deal.body.deal.id as string;
    expect(
      (
        await f.mutate(0, f.path(`deals/${dealId}/move`), {
          pipelineId: won.pipelineId,
          stageId: won.id,
          revision: 0,
        })
      ).status,
    ).toBe(200);
    await waitForRun(id, 'SUCCEEDED');
    expect(
      await f.db.recordActivity.findMany({ where: { dealId } }),
    ).toMatchObject([
      {
        title: 'Start customer onboarding',
        kind: 'TASK',
        assigneeMembershipId: f.memberships[0],
      },
    ]);
  });
});
