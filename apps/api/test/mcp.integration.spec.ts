import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import request from 'supertest';
import { z } from 'zod';
import { SettingsFixture } from './settings-fixture.js';

describe('MCP integrations', () => {
  const f = new SettingsFixture();
  const publicOrigin = 'https://crm.example.test';
  const issuer = 'https://identity.example.test';
  const resource = () => `${publicOrigin}/api/v1/mcp/${f.organizations[0]}`;

  const realFetch = globalThis.fetch;
  const connection = {
    label: 'Sales assistant',
    clientId: 'sales-app',
    subject: 'owner-identity',
  };
  const settings = () => f.path('mcp/settings');
  const grants = () => f.path('mcp/grants');
  const introspection = (changes: Record<string, unknown> = {}) => {
    globalThis.fetch = async (input, init) => {
      if (String(input) !== issuer + '/introspect')
        return realFetch(input, init);
      expect(init?.redirect).toBe('error');
      expect(String(init?.body)).toContain('token=fixture-access-token');
      return Response.json({
        active: true,
        iss: issuer,
        aud: [resource()],
        sub: connection.subject,
        client_id: connection.clientId,
        scope: 'crm:read',
        exp: Math.floor(Date.now() / 1000) + 300,
        ...changes,
      });
    };
  };

  beforeAll(async () => {
    Object.assign(f.config, {
      MCP_OAUTH: {
        publicOrigin,
        issuer,
        introspectionUrl: `${issuer}/introspect`,
        clientId: 'crm',
        clientSecret: 'fixture-secret',
      },
    });
    await f.start();
    await f.app.listen(0, '127.0.0.1');
  });
  beforeEach(() => f.seed());
  afterEach(async () => {
    globalThis.fetch = realFetch;
    f.config.MCP_SUPPORT = undefined;
    await f.cleanup();
  });
  afterAll(() => f.close());

  it('advertises the workspace OAuth resource and challenges an unauthenticated request', async () => {
    const path = `/api/v1/mcp/${f.organizations[0]}`;
    const metadata = `/.well-known/oauth-protected-resource${path}`;
    await request(f.app.getHttpServer())
      .get(metadata)
      .expect(200)
      .expect({
        resource: resource(),
        authorization_servers: [issuer],
        scopes_supported: ['crm:read'],
        bearer_methods_supported: ['header'],
      });
    const response = await request(f.app.getHttpServer())
      .post(path)
      .send({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
      .expect(401);
    expect(response.headers['www-authenticate']).toContain(
      `resource_metadata="${publicOrigin}${metadata}"`,
    );
  });
  it('runs both read-only tools through MCP within the approved workspace and revokes access', async () => {
    const organizationId = f.organizations[0]!;
    const foreign = f.organizations[1]!;
    await f.db.contact.createMany({
      data: [
        {
          organizationId,
          firstName: 'Morgan',
          lastName: 'Visible',
          email: 'private@example.test',
        },
        { organizationId: foreign, firstName: 'Morgan', lastName: 'Foreign' },
      ],
    });
    await f.db.lead.create({
      data: {
        organizationId,
        firstName: 'Lead',
        source: 'Referral',
      },
    });
    expect((await f.mutate(1, grants(), connection, 'post')).status).toBe(403);
    expect((await f.mutate(0, grants(), connection, 'post')).status).toBe(201);
    expect((await f.mutate(0, grants(), connection, 'post')).status).toBe(409);

    introspection();
    const serverUrl = await f.app.getUrl();
    const transport = new StreamableHTTPClientTransport(new URL(resource()), {
      requestInit: {
        headers: { Authorization: 'Bearer fixture-access-token' },
      },
      fetch: (url, init) =>
        realFetch(serverUrl + new URL(String(url)).pathname, init),
    });
    const client = new Client({ name: 'crm-test', version: '1.0.0' });
    try {
      await client.connect(transport);
      const { tools } = await client.listTools();
      expect(tools.map((tool) => tool.name).sort()).toEqual([
        'find_records',
        'run_report',
      ]);
      const contacts = await client.callTool({
        name: 'find_records',
        arguments: { kind: 'contact', keywords: 'Morgan', owner: null },
      });
      expect(contacts.structuredContent).toMatchObject({
        records: [
          {
            name: 'Morgan Visible',
            url: expect.stringContaining('/contacts/'),
          },
        ],
      });
      expect(JSON.stringify(contacts)).not.toMatch(/Foreign|private@example/);
      const report = await client.callTool({
        name: 'run_report',
        arguments: { kind: 'LEAD_SOURCE', days: 7 },
      });
      expect(report.structuredContent).toMatchObject({
        report: { kind: 'LEAD_SOURCE', days: 7 },
      });
      expect(JSON.stringify(report)).toContain('Referral');
      await f.db.organizationMembership.update({
        where: { id: f.memberships[0]! },
        data: { roleId: f.roles.get('VIEWER')! },
      });
      // An OAuth grant follows the member's current permissions.
      const directoryPermission = await f.db.permission.findUniqueOrThrow({
        where: { key: 'contacts.read' },
      });
      await f.db.rolePermission.deleteMany({
        where: {
          roleId: f.roles.get('VIEWER')!,
          permissionId: directoryPermission.id,
        },
      });
      const restricted = await client.callTool({
        name: 'find_records',
        arguments: { kind: 'contact', keywords: 'Morgan', owner: null },
      });
      expect(restricted.isError).toBe(true);
    } finally {
      await client.close();
    }

    await f.db.organizationMembership.update({
      where: { id: f.memberships[0]! },
      data: { roleId: f.roles.get('OWNER')! },
    });
    const owner = await f.agent();
    const view = await owner.get('/api/v1/' + settings()).expect(200);
    const id = view.body.grants[0].id as string;
    expect(
      (await f.mutate(2, f.path('mcp/grants/' + id, foreign), {}, 'delete'))
        .status,
    ).toBe(404);
    expect((await f.mutate(0, grants() + '/' + id, {}, 'delete')).status).toBe(
      200,
    );
    await request(f.app.getHttpServer())
      .post(new URL(resource()).pathname)
      .set('Authorization', 'Bearer fixture-access-token')
      .send({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
      .expect(403);
    const audits = await f.db.auditLog.findMany({
      where: { organizationId, action: { startsWith: 'mcp.' } },
    });
    expect(audits.map(({ action }) => action).sort()).toEqual([
      'mcp.connection_approved',
      'mcp.connection_revoked',
      'mcp.crm_lookup',
      'mcp.crm_lookup',
    ]);
    expect(JSON.stringify(audits)).not.toMatch(
      /Morgan|fixture-access-token|owner-identity/,
    );
  });

  it('requires a live OAuth token with the exact workspace audience and an allowed origin', async () => {
    const path = new URL(resource()).pathname;
    const send = () =>
      request(f.app.getHttpServer())
        .post(path)
        .set('Authorization', 'Bearer fixture-access-token')
        .send({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    for (const claims of [
      { aud: [resource().replace(f.organizations[0]!, f.organizations[1]!)] },
      { exp: 0 },
      { active: false },
      { iss: publicOrigin },
    ]) {
      introspection(claims);
      await send().expect(401);
    }
    introspection({ scope: 'openid' });
    const insufficient = await send().expect(403);
    expect(insufficient.headers['www-authenticate']).toContain(
      'error="insufficient_scope"',
    );
    await send().set('Origin', 'https://unapproved.example.test').expect(403);
  });

  it('calls the approved support tool with explicit search text and rechecks approval after the call', async () => {
    const organizationId = f.organizations[0]!;
    const supportUrl = 'https://support.example.test/mcp';
    f.config.MCP_SUPPORT = {
      organizationId,
      url: supportUrl,
      bearerToken: 'fixture-support-token',
    };
    const path = f.path('mcp/support');
    const search = () =>
      f.mutate(1, path + '/search', { query: 'Morgan' }, 'post');
    expect((await search()).status).toBe(404);
    expect((await f.mutate(1, path, { enabled: true }, 'put')).status).toBe(
      403,
    );
    expect((await f.mutate(0, path, { enabled: true }, 'put')).status).toBe(
      200,
    );

    let calls = 0;
    let revoke = false;
    const handler = createMcpHandler(() => {
      const server = new McpServer({
        name: 'support-fixture',
        version: '1.0.0',
      });
      server.registerTool(
        'search_support_tickets',
        {
          inputSchema: z.strictObject({ query: z.string(), limit: z.number() }),
          description: 'Search support tickets',
        },
        async (args) => {
          calls++;
          expect(args).toEqual({ query: 'Morgan', limit: 5 });
          if (revoke)
            expect(
              (await f.mutate(0, path, { enabled: false }, 'put')).status,
            ).toBe(200);
          return {
            structuredContent: {
              tickets: [
                { id: 'T-17', title: 'Account question', status: 'Open' },
              ],
            },
            content: [],
          };
        },
      );
      return server;
    });
    globalThis.fetch = (input, init) => {
      if (String(input) !== supportUrl) return realFetch(input, init);
      expect(new Headers(init?.headers).get('authorization')).toBe(
        'Bearer fixture-support-token',
      );
      expect(init?.redirect).toBe('error');
      return handler.fetch(new Request(input, init));
    };
    const result = await search();
    expect(result.status).toBe(200);
    expect(result.body.tickets).toEqual([
      { id: 'T-17', title: 'Account question', status: 'Open' },
    ]);
    revoke = true;
    expect((await search()).status).toBe(404);
    expect((await search()).status).toBe(404);
    expect(calls).toBe(2);
  });
});
