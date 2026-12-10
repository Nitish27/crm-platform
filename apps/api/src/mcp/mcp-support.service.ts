import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { mcpSupportResultsSchema } from '@crm/contracts';
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { requireGenerationBudget } from '../ai/generation-limit.js';
import { writeAudit } from '../audit/audit-writer.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { SafeProblem } from '../common/safe-problem.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { boundedMcpFetch } from './mcp-oauth.js';
import { McpSettingsService } from './mcp-settings.service.js';

@Injectable()
export class McpSupportService {
  constructor(
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
    @Inject(McpSettingsService) private readonly settings: McpSettingsService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async access(tenant: TenantContext) {
    return {
      available: await this.settings.supportEnabled(
        this.database.client,
        tenant,
        'directory.read',
      ),
    };
  }

  async lookup(scope: CollaborationScope, query: string) {
    const { organizationId, userId } = scope.tenant;
    const action = 'mcp.support_lookup';
    const connector = await this.transactions.run(
      scope,
      'directory.read',
      async (db) => {
        const config = this.settings.supportConfig(organizationId);
        if (
          !config ||
          !(await this.settings.supportEnabled(
            db,
            scope.tenant,
            'directory.read',
          ))
        )
          throw new NotFoundException();
        await requireGenerationBudget(
          db,
          organizationId,
          action,
          'The workspace reached its support lookup limit.',
        );
        await writeAudit(db, {
          organizationId,
          actorUserId: userId,
          action,
          resourceId: organizationId,
          resourceLabel: 'Support ticket connector',
        });
        return config;
      },
    );

    const result = await this.callConnector(connector, query).catch(() => {
      throw new SafeProblem(
        'MCP_SUPPORT_UNAVAILABLE',
        502,
        'Support tickets could not be loaded. Try again.',
      );
    });
    return this.transactions.run(scope, 'directory.read', async (db) => {
      if (
        !(await this.settings.supportEnabled(
          db,
          scope.tenant,
          'directory.read',
        ))
      )
        throw new NotFoundException();
      return result;
    });
  }

  private async callConnector(
    connector: { url: string; bearerToken: string },
    query: string,
  ) {
    const url = new URL(connector.url);
    const signal = AbortSignal.timeout(7_000);
    const transport = new StreamableHTTPClientTransport(url, {
      requestInit: {
        headers: { Authorization: `Bearer ${connector.bearerToken}` },
        redirect: 'error',
      },
      fetch: (input, init) => {
        if (String(input) !== url.href)
          throw new Error('Unexpected MCP destination');
        return boundedMcpFetch(input, init ?? {}, signal);
      },
    });
    const client = new Client({ name: 'crm-platform', version: '0.1.0' });
    try {
      await client.connect(transport);
      const output = await client.callTool(
        {
          name: 'search_support_tickets',
          arguments: { query, limit: 5 },
        },
        { signal },
      );
      if (output.isError) throw new Error('Support search failed');
      return mcpSupportResultsSchema.parse(output.structuredContent);
    } finally {
      await client.close();
    }
  }
}
