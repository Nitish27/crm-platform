import { Inject, Injectable } from '@nestjs/common';
import { requireGenerationBudget } from '../ai/generation-limit.js';
import {
  assistantCapabilities,
  requireAssistantTools,
  type AssistantToolCall,
} from '../assistant/assistant-tool-plan.js';
import { runAssistantTool } from '../assistant/assistant-tools.js';
import { writeAudit } from '../audit/audit-writer.js';
import { lockAccount } from '../auth/auth-transactions.js';
import {
  AuthorizationService,
  roleAuthority,
} from '../authorization/authorization.service.js';
import { lockOrganization } from '../authorization/collaboration-transactions.js';
import { CollaborationError } from '../authorization/collaboration-error.js';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';
import { DirectoryRepository } from '../directory/directory.repository.js';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import type { McpPrincipal } from './mcp-oauth.js';

const recordPaths = {
  lead: 'leads',
  company: 'companies',
  contact: 'contacts',
  deal: 'deals',
};

type GrantedContext = TenantContext & { grantId: string };

@Injectable()
export class McpCrmService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(DirectoryRepository)
    private readonly directory: DirectoryRepository,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async access(organizationId: string, principal: McpPrincipal) {
    const db = this.database.client;
    const grant = await this.grant(db, organizationId, principal);
    if (!grant) return null;
    const context: GrantedContext = {
      grantId: grant.id,
      organizationId,
      membershipId: grant.membershipId,
      userId: grant.userId,
    };
    return { context, capabilities: await this.capabilities(db, context) };
  }

  async run(
    context: GrantedContext,
    principal: McpPrincipal,
    call: AssistantToolCall,
  ) {
    return this.database.client.$transaction(async (db) => {
      await lockAccount(db, context.userId);
      await lockOrganization(db, context.organizationId);
      const grant = await this.grant(db, context.organizationId, principal);
      if (!grant || grant.id !== context.grantId)
        throw new CollaborationError('FORBIDDEN');
      requireAssistantTools([call], await this.capabilities(db, context));
      const action = 'mcp.crm_lookup';
      await requireGenerationBudget(
        db,
        context.organizationId,
        action,
        'The workspace reached its MCP lookup limit.',
      );
      const result = await runAssistantTool(
        this.directory,
        db,
        context,
        call,
        new Date(),
      );
      await writeAudit(db, {
        organizationId: context.organizationId,
        actorUserId: context.userId,
        action,
        resourceId: grant.id,
        resourceLabel:
          call.tool === 'find_records' ? 'CRM record search' : 'CRM report',
      });
      if (result.tool === 'find_records') {
        return {
          ...result,
          records: result.records.map((record) => ({
            id: record.id,
            kind: record.kind,
            name: record.name,
            url: `${this.config.WEB_ORIGIN}/${recordPaths[record.kind]}/${record.id}`,
          })),
        };
      }
      return result;
    });
  }

  private grant(
    db: Prisma.TransactionClient,
    organizationId: string,
    principal: McpPrincipal,
  ) {
    return db.mcpGrant.findFirst({
      where: {
        organizationId,
        ...principal,
        member: { user: { emailVerifiedAt: { not: null } } },
      },
      select: { id: true, membershipId: true, userId: true },
    });
  }

  private async capabilities(
    db: Prisma.TransactionClient,
    context: TenantContext,
  ) {
    const actor = await this.authorization.require(
      context,
      'directory.read',
      db,
    );
    return assistantCapabilities(roleAuthority(actor.role).permissions);
  }
}
