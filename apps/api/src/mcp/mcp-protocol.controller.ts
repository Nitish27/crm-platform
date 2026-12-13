import {
  All,
  Body,
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  Req,
  Res,
} from '@nestjs/common';
import {
  assistantRecordFilterSchema,
  reportFilterSchema,
} from '@crm/contracts';
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { AssistantToolCall } from '../assistant/assistant-tool-plan.js';
import { McpCrmService } from './mcp-crm.service.js';
import { McpOAuth, MCP_SCOPE, mcpMetadataPath, mcpPath } from './mcp-oauth.js';

const workspaceId = z.uuid().transform((value) => value.toLowerCase());

@Controller()
export class McpProtocolController {
  constructor(
    @Inject(McpOAuth) private readonly oauth: McpOAuth,
    @Inject(McpCrmService) private readonly crm: McpCrmService,
  ) {}

  @Get(mcpMetadataPath)
  @Header('Cache-Control', 'no-store')
  metadata(@Param('organizationId') raw: string) {
    const id = workspaceId.safeParse(raw);
    const metadata = id.success && this.oauth.metadata(id.data);
    if (!metadata) throw new NotFoundException();
    return metadata;
  }

  @All(mcpPath)
  async protocol(
    @Param('organizationId') raw: string,
    @Req() request: Request,
    @Res() response: Response,
    @Body() body: unknown,
  ) {
    const id = workspaceId.safeParse(raw);
    const resource = id.success && this.oauth.resource(id.data);
    if (!id.success || !resource) throw new NotFoundException();
    const organizationId = id.data;
    const origin = request.get('Origin');
    response.set('Cache-Control', 'no-store');
    if (origin && origin !== new URL(resource).origin) {
      response.status(403).end();
      return;
    }
    if (request.method !== 'POST') {
      response.set('Allow', 'POST').status(405).end();
      return;
    }
    const token = request.get('Authorization');
    const auth = await this.oauth
      .authenticate(organizationId, token)
      .catch(() => undefined);
    if (auth === undefined) {
      response.status(503).end();
      return;
    }
    if (!auth || !auth.scopeAllowed) {
      const metadata = new URL(
        '/' + mcpMetadataPath.replace(':organizationId', organizationId),
        resource,
      );
      const error = auth
        ? 'insufficient_scope'
        : token
          ? 'invalid_token'
          : null;
      const challenge = error ? `error="${error}", ` : '';
      response
        .set(
          'WWW-Authenticate',
          `Bearer ${challenge}resource_metadata="${metadata}", scope="${MCP_SCOPE}"`,
        )
        .status(auth ? 403 : 401)
        .end();
      return;
    }
    const { principal } = auth;
    const access = await this.crm.access(organizationId, principal);
    const envelope = z.object({ method: z.string() }).safeParse(body);
    if (
      !envelope.success ||
      ![
        'server/discover',
        'initialize',
        'notifications/initialized',
        'ping',
        'tools/list',
        'tools/call',
      ].includes(envelope.data.method)
    ) {
      response.status(400).json({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Unsupported MCP request' },
      });
      return;
    }
    if (!access) {
      response.status(403).end();
      return;
    }
    const run = async (call: AssistantToolCall) => {
      try {
        const data = await this.crm.run(access.context, principal, call);
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(data) }],
          structuredContent: data,
        };
      } catch {
        return {
          isError: true,
          content: [
            {
              type: 'text' as const,
              text: 'The CRM lookup could not be completed for this connection.',
            },
          ],
        };
      }
    };
    const handler = createMcpHandler(
      () => {
        const server = new McpServer(
          { name: 'crm-platform', version: '0.1.0' },
          { capabilities: { tools: {} } },
        );
        if (access.capabilities.recordKinds.length) {
          server.registerTool(
            'find_records',
            {
              description:
                'Search one readable CRM record type. Results include CRM links.',
              inputSchema: assistantRecordFilterSchema.extend({
                kind: z.enum(access.capabilities.recordKinds),
              }),
              annotations: { readOnlyHint: true },
            },
            (filter) => run({ tool: 'find_records', filter }),
          );
        }
        if (access.capabilities.reportKinds.length) {
          server.registerTool(
            'run_report',
            {
              description:
                'Preview a readable CRM report for the selected UTC period.',
              inputSchema: reportFilterSchema.extend({
                kind: z.enum(access.capabilities.reportKinds),
              }),
              annotations: { readOnlyHint: true },
            },
            (filter) => run({ tool: 'run_report', filter }),
          );
        }
        return server;
      },
      { responseMode: 'json', logger: {} },
    );

    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) {
      if (
        typeof value === 'string' &&
        (name.startsWith('mcp-') ||
          name === 'accept' ||
          name === 'content-type')
      )
        headers.set(name, value);
    }
    const result = await handler.fetch(
      new globalThis.Request(resource, {
        method: request.method,
        headers,
        body: JSON.stringify(body),
      }),
    );
    result.headers.forEach((value, name) => response.set(name, value));
    response.set('Cache-Control', 'no-store');
    response
      .status(result.status)
      .send(Buffer.from(await result.arrayBuffer()));
  }
}
