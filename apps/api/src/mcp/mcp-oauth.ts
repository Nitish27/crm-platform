import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';

export const MCP_SCOPE = 'crm:read';
export const mcpPath = 'mcp/:organizationId';
export const mcpMetadataPath =
  '.well-known/oauth-protected-resource/api/v1/' + mcpPath;
const claims = z.object({
  active: z.literal(true),
  iss: z.string().max(512),
  aud: z.union([z.string(), z.array(z.string()).max(10)]),
  sub: z.string().min(1).max(200),
  client_id: z.string().min(1).max(200),
  scope: z.string().max(2048),
  exp: z.number().int(),
});

export async function boundedMcpFetch(
  input: Parameters<typeof fetch>[0],
  init: RequestInit,
  signal: AbortSignal,
) {
  const response = await fetch(input, {
    ...init,
    redirect: 'error',
    signal: init.signal ? AbortSignal.any([signal, init.signal]) : signal,
  });
  let size = 0;
  const body = response.body?.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.byteLength;
        if (size > 128 * 1024) throw new Error('MCP response is too large');
        controller.enqueue(chunk);
      },
    }),
  );
  return new Response(body, {
    status: response.status,
    headers: response.headers,
  });
}

const encoded = (value: string) =>
  new URLSearchParams({ v: value }).toString().slice(2);

@Injectable()
export class McpOAuth {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  resource(organizationId: string) {
    const provider = this.config.MCP_OAUTH;
    return provider
      ? `${provider.publicOrigin}/api/v1/mcp/${organizationId}`
      : null;
  }

  metadata(organizationId: string) {
    const resource = this.resource(organizationId);
    if (!resource || !this.config.MCP_OAUTH) return null;
    return {
      resource,
      authorization_servers: [this.config.MCP_OAUTH.issuer],
      scopes_supported: [MCP_SCOPE],
      bearer_methods_supported: ['header'],
    };
  }

  async authenticate(organizationId: string, authorization?: string) {
    const config = this.config.MCP_OAUTH;
    const token = authorization?.match(
      /^Bearer ([A-Za-z0-9._~+/-]{1,8192}=*)$/i,
    )?.[1];
    if (!config || !token) return null;
    const credentials = Buffer.from(
      `${encoded(config.clientId)}:${encoded(config.clientSecret)}`,
    ).toString('base64');
    const response = await boundedMcpFetch(
      config.introspectionUrl,
      {
        method: 'POST',
        headers: { Authorization: `Basic ${credentials}` },
        body: new URLSearchParams({ token, token_type_hint: 'access_token' }),
      },
      AbortSignal.timeout(4_000),
    );
    if (!response.ok) throw new Error('MCP OAuth provider unavailable');
    const parsed = claims.safeParse(await response.json());
    if (!parsed.success) return null;
    const { aud, exp, iss, scope, sub, client_id } = parsed.data;
    if (
      iss !== config.issuer ||
      exp <= Date.now() / 1000 ||
      ![aud].flat().includes(this.resource(organizationId) ?? '')
    )
      return null;
    return {
      principal: { issuer: iss, subject: sub, clientId: client_id },
      scopeAllowed: scope.split(' ').includes(MCP_SCOPE),
    };
  }
}

export type McpPrincipal = NonNullable<
  Awaited<ReturnType<McpOAuth['authenticate']>>
>['principal'];
