import { randomUUID } from 'node:crypto';
import { conversationSummaryDraftSchema } from '@crm/contracts';
import { SettingsFixture } from './settings-fixture.js';

const conversation =
  'Avery asked for an implementation estimate. Casey agreed to send a proposal on Friday.';
const summary = {
  title: 'Implementation discussion',
  overview: 'Avery asked for an estimate.',
  keyPoints: ['A proposal is needed.'],
  actionItems: ['Casey will send the proposal on Friday.'],
};
const providerReply = (value: unknown) =>
  Response.json({
    status: 'completed',
    output: [
      {
        type: 'message',
        role: 'assistant',
        content: [{ type: 'output_text', text: JSON.stringify(value) }],
      },
    ],
  });

describe('AI conversation summaries', () => {
  const f = new SettingsFixture();
  const beforeFetch = globalThis.fetch;
  const path = (action: string, organizationId = f.organizations[0]!) =>
    f.path('activities/conversation-summary/' + action, organizationId);
  const createContact = async (
    actor = 0,
    organizationId = f.organizations[0]!,
  ) => {
    const result = await f.mutate(
      actor,
      f.path('contacts', organizationId),
      {
        firstName: 'CRM-only name',
        email: 'private-crm-contact@example.test',
      },
      'post',
    );
    expect(result.status).toBe(201);
    return { id: result.body.contact.id as string, kind: 'contact' } as const;
  };
  function configure(
    implementation: (init?: RequestInit) => Response | Promise<Response>,
  ) {
    f.config.OPENAI_API_KEY = 'sk-summary-fixture';
    f.config.AI_SUMMARY_MODEL = 'summary-model-fixture';
    f.config.AI_SUMMARY_WORKSPACES = [f.organizations[0]!];
    globalThis.fetch = (input, init) =>
      String(input) === 'https://api.openai.com/v1/responses'
        ? Promise.resolve(implementation(init))
        : beforeFetch(input, init);
  }
  beforeAll(() => f.start());
  beforeEach(async () => {
    f.config.AI_SUMMARY_WORKSPACES = [];
    await f.seed();
  });
  afterEach(async () => {
    globalThis.fetch = beforeFetch;
    await f.cleanup();
  });
  afterAll(() => f.close());

  it('reports availability and rejects generation when the workspace has no configured model', async () => {
    const record = await createContact();
    await (
      await f.agent()
    )
      .get('/api/v1/' + path('access'))
      .expect(200)
      .expect({ available: false });
    const draft = await f.mutate(
      0,
      path('draft'),
      { record, revision: 0, conversation },
      'post',
    );
    expect(draft.status).toBe(503);
    expect(draft.body.code).toBe('AI_SUMMARY_UNAVAILABLE');
  });

  it('keeps model output separate until approval and saves the approved note exactly once', async () => {
    const record = await createContact();
    const otherRecord = await createContact();
    const foreignWorkspace = f.organizations[1]!;
    const foreignRecord = await createContact(2, foreignWorkspace);
    let calls = 0;
    configure((init) => {
      calls++;
      const request = JSON.parse(String(init?.body));
      expect(request).toMatchObject({
        model: 'summary-model-fixture',
        store: false,
        text: { format: { name: 'conversation_summary', strict: true } },
      });
      expect(request.tools).toBeUndefined();
      expect(JSON.parse(request.input)).toEqual({ conversation });
      expect(String(init?.body)).not.toContain(record.id);
      expect(String(init?.body)).not.toContain('CRM-only name');
      expect(String(init?.body)).not.toContain(
        'private-crm-contact@example.test',
      );
      return providerReply(summary);
    });
    const owner = await f.agent();
    const input = { record, revision: 0, conversation };
    await owner
      .get('/api/v1/' + path('access'))
      .expect(200)
      .expect({ available: true });
    await owner
      .post('/api/v1/' + path('draft'))
      .send(input)
      .expect(403);
    expect(
      (
        await f.mutate(
          0,
          path('draft'),
          { ...input, record: foreignRecord },
          'post',
        )
      ).status,
    ).toBe(404);
    expect((await f.mutate(2, path('draft'), input, 'post')).status).toBe(404);
    expect(
      (
        await f.mutate(
          2,
          path('draft', foreignWorkspace),
          { ...input, record: foreignRecord },
          'post',
        )
      ).status,
    ).toBe(503);
    expect(
      (
        await f.mutate(
          0,
          path('draft'),
          { ...input, conversation: 'Too short' },
          'post',
        )
      ).status,
    ).toBe(400);
    expect(calls).toBe(0);

    const generated = await f.mutate(0, path('draft'), input, 'post');
    expect(generated.status).toBe(201);
    const draft = conversationSummaryDraftSchema.parse(generated.body);
    expect(draft.summary).toEqual(summary);
    expect(calls).toBe(1);
    expect(
      await f.db.recordActivity.count({ where: { contactId: record.id } }),
    ).toBe(0);

    const approved = {
      draftId: draft.draftId,
      record,
      revision: 0,
      title: 'Reviewed discussion notes',
      body: 'Casey will send a revised proposal on Friday.',
    };
    await owner
      .post('/api/v1/' + path('approve'))
      .send(approved)
      .expect(403);
    expect(
      (
        await f.mutate(
          0,
          path('approve'),
          { ...approved, record: otherRecord },
          'post',
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await f.mutate(
          0,
          path('approve'),
          { ...approved, draftId: randomUUID() },
          'post',
        )
      ).status,
    ).toBe(404);
    expect((await f.mutate(1, path('approve'), approved, 'post')).status).toBe(
      404,
    );

    const save = () => f.mutate(0, path('approve'), approved, 'post');
    const results = await Promise.all([save(), save()]);
    expect(results.map(({ status }) => status)).toEqual([201, 201]);
    expect(results[0]!.body.activity).toMatchObject({
      id: draft.draftId,
      kind: 'NOTE',
      title: approved.title,
      body: approved.body,
      record,
    });
    expect(results[1]!.body.activity).toEqual(results[0]!.body.activity);
    await owner
      .get('/api/v1/' + f.path('activities'))
      .query({ recordKind: 'contact', recordId: record.id })
      .expect(200)
      .expect(({ body }) => expect(body.activities).toHaveLength(1));
    expect(
      await f.db.recordActivity.count({
        where: { contactId: record.id, kind: 'TASK' },
      }),
    ).toBe(0);
    expect(
      (
        await f.mutate(
          0,
          path('approve'),
          { ...approved, body: 'An edited retry' },
          'post',
        )
      ).status,
    ).toBe(409);
    const audit = await f.db.auditLog.findMany({
      where: {
        organizationId: f.organizations[0]!,
        action: { startsWith: 'activity.conversation_summary_' },
      },
    });
    expect(audit).toHaveLength(3);
    expect(JSON.stringify(audit)).not.toContain(conversation);
    expect(JSON.stringify(audit)).not.toContain(approved.body);

    expect(
      (
        await f.mutate(
          0,
          f.path('activities/' + draft.draftId),
          { revision: 0 },
          'delete',
        )
      ).status,
    ).toBe(200);
    expect((await save()).status).toBe(409);
    expect(
      await f.db.recordActivity.findFirst({ where: { id: draft.draftId } }),
    ).toBeNull();
  });

  it('rejects read-only access, fails safely on malformed output, and counts attempts toward the workspace limit', async () => {
    const organizationId = f.organizations[0]!;
    const record = await createContact();
    let calls = 0;
    configure(() => {
      calls++;
      return providerReply({ ...summary, newTasks: true });
    });
    await f.db.organizationMembership.update({
      where: { id: f.memberships[1]! },
      data: { roleId: f.roles.get('VIEWER')! },
    });
    const input = { record, revision: 0, conversation };
    expect((await f.mutate(1, path('draft'), input, 'post')).status).toBe(403);
    expect((await f.mutate(0, path('draft'), input, 'post')).body.code).toBe(
      'AI_SUMMARY_GENERATION_FAILED',
    );
    await f.db.auditLog.createMany({
      data: Array.from({ length: 19 }, () => ({
        organizationId,
        action: 'activity.conversation_summary_requested',
        resourceType: 'activity',
      })),
    });
    expect((await f.mutate(0, path('draft'), input, 'post')).status).toBe(429);
    expect(calls).toBe(1);
    expect(
      await f.db.recordActivity.count({ where: { contactId: record.id } }),
    ).toBe(0);
  });

  it('rechecks the record revision after generation and before first approval', async () => {
    const record = await createContact();
    configure(() => providerReply(summary));
    const input = { record, revision: 0, conversation };
    const generated = await f.mutate(0, path('draft'), input, 'post');
    expect(generated.status).toBe(201);
    const approval = {
      draftId: generated.body.draftId,
      record,
      revision: 0,
      title: summary.title,
      body: summary.overview,
    };

    let markStarted!: () => void;
    let finishDraft!: (response: Response) => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const reply = new Promise<Response>((resolve) => {
      finishDraft = resolve;
    });
    configure(() => {
      markStarted();
      return reply;
    });
    const pending = f.mutate(0, path('draft'), input, 'post');
    await Promise.race([
      started,
      pending.then((result) => {
        throw new Error(
          'Expected generation to reach the model, got ' + result.status,
        );
      }),
    ]);
    try {
      expect(
        (
          await f.mutate(0, f.path('contacts/' + record.id), {
            revision: 0,
            firstName: 'Updated',
          })
        ).status,
      ).toBe(200);
    } finally {
      finishDraft(providerReply(summary));
    }
    expect((await pending).body.code).toBe('CRM_RECORD_CONFLICT');
    expect(
      (await f.mutate(0, path('approve'), approval, 'post')).body.code,
    ).toBe('CRM_RECORD_CONFLICT');
    expect(
      await f.db.recordActivity.count({ where: { contactId: record.id } }),
    ).toBe(0);
  });
});
