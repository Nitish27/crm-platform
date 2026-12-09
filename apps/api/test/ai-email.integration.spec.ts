import { randomUUID } from 'node:crypto';
import { aiEmailDraftResultSchema } from '@crm/contracts';
import { decryptMail } from '../src/mail/mail-crypto.js';
import { SettingsFixture } from './settings-fixture.js';

const request = {
  contactRevision: 0,
  purpose: 'FOLLOW_UP',
  tone: 'PROFESSIONAL',
  brief: 'Ask about scheduling a product walkthrough.',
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
const exampleDraft = {
  subject: 'Product walkthrough',
  body: 'Would a short product walkthrough be helpful?',
};

describe('AI email assistant', () => {
  const f = new SettingsFixture();
  const previousFetch = globalThis.fetch;
  const createContact = async (
    actor = 0,
    organizationId = f.organizations[0]!,
  ) => {
    const result = await f.mutate(
      actor,
      f.path('contacts', organizationId),
      {
        firstName: 'Casey',
        lastName: 'Recipient',
        email: 'private-recipient@example.test',
      },
      'post',
    );
    expect(result.status).toBe(201);
    return result.body.contact.id as string;
  };
  function configureProvider(
    implementation: (init?: RequestInit) => Response | Promise<Response>,
  ) {
    f.config.OPENAI_API_KEY = 'sk-email-assistant-test-fixture';
    f.config.AI_EMAIL_MODEL = 'structured-output-fixture';
    f.config.AI_EMAIL_WORKSPACES = [f.organizations[0]!];
    globalThis.fetch = (input, init) =>
      String(input) === 'https://api.openai.com/v1/responses'
        ? Promise.resolve(implementation(init))
        : previousFetch(input, init);
  }

  beforeAll(() => f.start());
  beforeEach(async () => {
    delete f.config.OPENAI_API_KEY;
    delete f.config.AI_EMAIL_MODEL;
    f.config.AI_EMAIL_WORKSPACES = [];
    await f.seed();
  });
  afterEach(async () => {
    globalThis.fetch = previousFetch;
    await f.cleanup();
  });
  afterAll(() => f.close());

  it('reports a safe unavailable state when no provider is configured', async () => {
    const contactId = await createContact();
    const response = await f.mutate(
      0,
      f.path('integrations/email/draft'),
      { ...request, contactId },
      'post',
    );
    expect(response.status).toBe(503);
    expect(response.body.code).toBe('AI_EMAIL_UNAVAILABLE');
  });

  it('shares only the brief with the model and queues only the reviewed text', async () => {
    const contactId = await createContact();
    let providerCalls = 0;
    configureProvider((init) => {
      providerCalls++;
      const payload = JSON.parse(String(init?.body));
      expect(init?.method).toBe('POST');
      expect(payload).toMatchObject({
        model: 'structured-output-fixture',
        store: false,
        text: { format: { strict: true, type: 'json_schema' } },
      });
      expect(payload.tools).toBeUndefined();
      expect(JSON.parse(payload.input)).toEqual({
        purpose: request.purpose,
        tone: request.tone,
        brief: request.brief,
      });
      expect(String(init?.body)).not.toContain(contactId);
      expect(String(init?.body)).not.toContain(
        'private-recipient@example.test',
      );
      expect(String(init?.body)).not.toContain('Settings workspace');
      return providerReply(exampleDraft);
    });
    const owner = await f.agent();
    const route = f.path('integrations/email/draft');
    await owner
      .post('/api/v1/' + route)
      .send({ ...request, contactId })
      .expect(403);
    expect(
      (await f.mutate(1, route, { ...request, contactId }, 'post')).status,
    ).toBe(403);
    const foreign = f.organizations[1]!;
    expect(
      (
        await f.mutate(
          2,
          f.path('integrations/email/draft', foreign),
          { ...request, contactId: await createContact(2, foreign) },
          'post',
        )
      ).body.code,
    ).toBe('AI_EMAIL_UNAVAILABLE');
    expect(
      (
        await f.mutate(
          0,
          route,
          { ...request, contactId: await createContact(2, foreign) },
          'post',
        )
      ).status,
    ).toBe(404);
    expect(providerCalls).toBe(0);

    const generated = await f.mutate(
      0,
      route,
      { ...request, contactId },
      'post',
    );
    expect(generated.status).toBe(201);
    const { draft } = aiEmailDraftResultSchema.parse(generated.body);
    expect(draft.body).toBe('Hi Casey,\n\n' + exampleDraft.body);
    expect(providerCalls).toBe(1);
    expect(
      await f.db.mailDelivery.count({ where: { crmContactId: contactId } }),
    ).toBe(0);

    const sendPath = f.path('integrations/email/reviewed');
    const review = {
      contactId,
      contactRevision: 0,
      requestKey: randomUUID(),
      subject: 'A walkthrough next week',
      body: draft.body + '\nPlease reply with a preferred time.',
    };
    expect(
      (
        await f.mutate(
          0,
          sendPath,
          { ...review, subject: 'Hello\r\nBcc: wrong@example.test' },
          'post',
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await f.mutate(
          0,
          sendPath,
          { ...review, to: 'wrong@example.test' },
          'post',
        )
      ).status,
    ).toBe(400);
    const submissions = await Promise.all([
      f.mutate(0, sendPath, review, 'post'),
      f.mutate(0, sendPath, review, 'post'),
    ]);
    expect(submissions.map(({ status }) => status)).toEqual([201, 201]);
    const [message] = submissions.map(({ body }) => body.message);
    expect(submissions[1]!.body.message).toEqual(message);
    expect(message.templateId).toBeNull();
    const row = await f.db.mailDelivery.findUniqueOrThrow({
      where: { id: message.id },
    });
    expect(row.payload).not.toContain(review.subject);
    expect(decryptMail(f.config.AUTH_SECRET, row.payload!)).toEqual({
      to: 'private-recipient@example.test',
      subject: review.subject,
      text: review.body,
    });
    expect(
      (await f.mutate(0, sendPath, { ...review, body: 'Changed text' }, 'post'))
        .status,
    ).toBe(409);
    const audit = await f.db.auditLog.findMany({
      where: {
        organizationId: f.organizations[0]!,
        action: {
          in: ['integration.ai_email_requested', 'integration.email_queued'],
        },
      },
    });
    expect(audit).toHaveLength(2);
    expect(JSON.stringify(audit)).not.toContain(request.brief);
    expect(JSON.stringify(audit)).not.toContain(review.body);
  });

  it('rejects malformed output and enforces the workspace generation budget before calling the model', async () => {
    const organizationId = f.organizations[0]!;
    const contactId = await createContact();
    let calls = 0;
    configureProvider(() => {
      calls++;
      return providerReply({
        ...exampleDraft,
        send: true,
        subject: 'Hello\nInjected header',
      });
    });
    const route = f.path('integrations/email/draft');
    const malformed = await f.mutate(
      0,
      route,
      { ...request, contactId },
      'post',
    );
    expect(malformed.status).toBe(502);
    expect(malformed.body.code).toBe('AI_EMAIL_GENERATION_FAILED');
    expect(malformed.text).not.toContain('Injected header');
    await f.db.auditLog.createMany({
      data: Array.from({ length: 19 }, () => ({
        organizationId,
        action: 'integration.ai_email_requested',
        resourceType: 'integration',
      })),
    });
    expect(
      (await f.mutate(0, route, { ...request, contactId }, 'post')).status,
    ).toBe(429);
    expect(calls).toBe(1);
    expect(
      await f.db.mailDelivery.count({ where: { crmContactId: contactId } }),
    ).toBe(0);
  });

  it('checks recipient revision again after the provider returns', async () => {
    const contactId = await createContact();
    let markStarted!: () => void;
    let finishDraft!: (response: Response) => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const response = new Promise<Response>((resolve) => {
      finishDraft = resolve;
    });
    configureProvider(() => {
      markStarted();
      return response;
    });
    const generation = f.mutate(
      0,
      f.path('integrations/email/draft'),
      { ...request, contactId },
      'post',
    );
    await started;
    try {
      const edit = await f.mutate(0, f.path('contacts/' + contactId), {
        revision: 0,
        email: 'updated-recipient@example.test',
      });
      expect(edit.status).toBe(200);
    } finally {
      finishDraft(providerReply(exampleDraft));
    }
    expect((await generation).body.code).toBe('CRM_RECORD_CONFLICT');
    const stale = await f.mutate(
      0,
      f.path('integrations/email/reviewed'),
      {
        contactId,
        contactRevision: 0,
        requestKey: randomUUID(),
        ...exampleDraft,
      },
      'post',
    );
    expect(stale.body.code).toBe('CRM_RECORD_CONFLICT');
    expect(
      await f.db.mailDelivery.count({ where: { crmContactId: contactId } }),
    ).toBe(0);
  });
});
