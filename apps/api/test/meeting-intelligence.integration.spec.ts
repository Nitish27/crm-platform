import { randomUUID } from 'node:crypto';
import { MAX_MEETING_AUDIO_BASE64 } from '@crm/contracts';
import { SettingsFixture } from './settings-fixture.js';

const input = {
  title: 'Private CRM meeting',
  description: '',
  contactId: null,
  startsAt: '2020-01-01T00:00:00.000Z',
  endsAt: '2020-01-01T01:00:00.000Z',
};
const transcript = 'The team agreed to send the revised proposal on Friday.';
const summary = {
  title: 'Proposal review',
  overview: 'The team reviewed the proposal.',
  decisions: ['Use the revised terms.'],
  keyPoints: [],
  actionItems: ['Send the revised proposal on Friday.'],
};

describe('AI meeting intelligence', () => {
  const f = new SettingsFixture();
  const beforeFetch = globalThis.fetch;
  const folder = (id: string, organizationId = f.organizations[0]!) =>
    f.path('integrations/meetings/' + id + '/recap', organizationId);
  const create = async (
    actor = 0,
    organizationId = f.organizations[0]!,
    fields: object = {},
  ) => {
    const result = await f.mutate(
      actor,
      f.path('integrations/meetings', organizationId),
      { ...input, ...fields },
      'post',
    );
    expect(result.status).toBe(201);
    return result.body.meeting.id as string;
  };
  function configure(
    provider: (url: string, init?: RequestInit) => Response | Promise<Response>,
  ) {
    f.config.OPENAI_API_KEY = 'sk-meeting-fixture';
    f.config.AI_MEETING_MODEL = 'fixture-model';
    f.config.AI_MEETING_WORKSPACES = [f.organizations[0]!];
    globalThis.fetch = (input, init) =>
      String(input).startsWith('https://api.openai.com/v1/')
        ? Promise.resolve(provider(String(input), init))
        : beforeFetch(input, init);
  }
  const modelResponse = () =>
    Response.json({
      status: 'completed',
      output: [
        {
          type: 'message',
          role: 'assistant',
          content: [{ type: 'output_text', text: JSON.stringify(summary) }],
        },
      ],
    });
  beforeAll(() => f.start());
  beforeEach(async () => {
    f.config.AI_MEETING_WORKSPACES = [];
    await f.seed();
  });
  afterEach(async () => {
    globalThis.fetch = beforeFetch;
    await f.cleanup();
  });
  afterAll(() => f.close());

  it('returns an empty recap and reports generation unavailable by default', async () => {
    const id = await create();
    await (
      await f.agent()
    )
      .get('/api/v1/' + folder(id))
      .expect(200)
      .expect({ recap: null, available: false });
    const result = await f.mutate(
      0,
      folder(id) + '/draft',
      { transcript, revision: 0 },
      'post',
    );
    expect(result.status).toBe(503);
  });

  it('transcribes a bounded upload and saves only approved recap text', async () => {
    const id = await create();
    const path = folder(id);
    const bytes = Buffer.alloc(80_000);
    bytes.write('RIFF', 0);
    bytes.write('WAVE', 8);
    let audioCalls = 0;
    let draftCalls = 0;
    configure(async (url, init) => {
      if (url.endsWith('/audio/transcriptions')) {
        audioCalls++;
        expect(init?.body).toBeInstanceOf(FormData);
        const form = init?.body as FormData;
        expect(form.get('model')).toBe('gpt-transcribe');
        const file = form.get('file') as File;
        expect(file.name).toBe('meeting.wav');
        expect(file.type).toBe('audio/wav');
        expect(Buffer.from(await file.arrayBuffer())).toEqual(bytes);
        return Response.json({ text: transcript, languages: [{ code: 'en' }] });
      }
      expect(url).toBe('https://api.openai.com/v1/responses');
      draftCalls++;
      const body = JSON.parse(String(init?.body));
      expect(body).toMatchObject({
        model: 'fixture-model',
        store: false,
        text: { format: { name: 'meeting_recap', strict: true } },
      });
      expect(body.tools).toBeUndefined();
      expect(JSON.parse(body.input)).toEqual({ transcript });
      expect(String(init?.body)).not.toContain(input.title);
      return modelResponse();
    });
    const owner = await f.agent();
    const upload = { revision: 0, audio: bytes.toString('base64') };
    await owner
      .post('/api/v1/' + path + '/transcribe')
      .send(upload)
      .expect(403);
    const invalid = await f.mutate(
      0,
      path + '/transcribe',
      { ...upload, audio: Buffer.alloc(80).toString('base64') },
      'post',
    );
    expect(invalid.status).toBe(400);
    expect(invalid.body.code).toBe('AI_MEETING_AUDIO_INVALID');
    const oversized = await f.mutate(
      0,
      path + '/transcribe',
      { ...upload, audio: 'A'.repeat(MAX_MEETING_AUDIO_BASE64 + 8192) },
      'post',
    );
    expect(oversized.status).toBe(413);
    const result = await f.mutate(0, path + '/transcribe', upload, 'post');
    expect(result.status).toBe(201);
    expect(result.body).toEqual({ transcript });
    expect(audioCalls).toBe(1);
    const draft = await f.mutate(
      0,
      path + '/draft',
      { transcript, revision: 0 },
      'post',
    );
    expect(draft.status).toBe(201);
    expect(draft.body.summary).toEqual(summary);
    expect(draftCalls).toBe(1);
    await owner
      .get('/api/v1/' + path)
      .expect(200)
      .expect({ recap: null, available: true });

    const approval = {
      revision: 0,
      draftId: draft.body.draftId,
      title: 'Approved notes',
      body: 'The revised proposal is due on Friday.',
    };
    expect(
      (
        await f.mutate(
          0,
          path + '/approve',
          { ...approval, draftId: randomUUID() },
          'post',
        )
      ).status,
    ).toBe(404);
    const saves = await Promise.all([
      f.mutate(0, path + '/approve', approval, 'post'),
      f.mutate(0, path + '/approve', approval, 'post'),
    ]);
    expect(saves.map(({ status }) => status)).toEqual([201, 201]);
    const recap = saves[0]!.body;
    expect(recap).toMatchObject({ ...approval, revision: 1 });
    expect(saves[1]!.body).toEqual(recap);
    expect(
      (
        await f.mutate(
          0,
          path + '/approve',
          { ...approval, body: 'Changed' },
          'post',
        )
      ).status,
    ).toBe(409);
    await (
      await f.agent(1)
    )
      .get('/api/v1/' + path)
      .expect(200)
      .expect({ recap, available: false });
    expect(
      (await f.mutate(1, path + '/approve', approval, 'post')).status,
    ).toBe(403);
    const audit = await f.db.auditLog.findMany({
      where: {
        organizationId: f.organizations[0]!,
        resourceId: id,
        action: {
          in: [
            'integration.meeting_transcription_requested',
            'integration.meeting_recap_prepared',
            'integration.meeting_recap_saved',
          ],
        },
      },
    });
    expect(audit).toHaveLength(3);
    expect(JSON.stringify(audit)).not.toContain(transcript);
    expect(JSON.stringify(audit)).not.toContain(approval.body);
  });

  it('blocks foreign, unfinished, and stale meetings and applies the generation budget', async () => {
    const id = await create();
    const other = f.organizations[1]!;
    const foreign = await create(2, other);
    const future = await create(0, f.organizations[0]!, {
      startsAt: '2099-01-01T00:00:00.000Z',
      endsAt: '2099-01-01T01:00:00.000Z',
    });
    let calls = 0;
    configure(() => {
      calls++;
      return modelResponse();
    });
    const source = { transcript, revision: 0 };
    expect(
      (await f.mutate(0, folder(foreign) + '/draft', source, 'post')).status,
    ).toBe(404);
    expect(
      (await f.mutate(2, folder(foreign, other) + '/draft', source, 'post'))
        .status,
    ).toBe(503);
    expect(
      (await f.mutate(0, folder(future) + '/draft', source, 'post')).status,
    ).toBe(409);
    expect(calls).toBe(0);
    const draft = await f.mutate(0, folder(id) + '/draft', source, 'post');
    expect(draft.status).toBe(201);
    const changed = await f.mutate(0, f.path('integrations/meetings/' + id), {
      ...input,
      title: 'Changed',
      revision: 0,
    });
    expect(changed.status).toBe(200);
    const stale = await f.mutate(
      0,
      folder(id) + '/approve',
      {
        revision: 0,
        draftId: draft.body.draftId,
        title: summary.title,
        body: summary.overview,
      },
      'post',
    );
    expect(stale.body.code).toBe('CRM_RECORD_CONFLICT');
    await f.db.auditLog.createMany({
      data: Array.from({ length: 19 }, () => ({
        organizationId: f.organizations[0]!,
        action: 'integration.meeting_recap_requested',
        resourceType: 'integration',
      })),
    });
    expect(
      (
        await f.mutate(
          0,
          folder(id) + '/draft',
          { ...source, revision: 1 },
          'post',
        )
      ).status,
    ).toBe(429);
    expect(calls).toBe(1);
  });
});
