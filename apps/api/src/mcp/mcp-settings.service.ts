import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { McpGrantInput } from '@crm/contracts';
import { createHmac } from 'node:crypto';
import { writeAudit } from '../audit/audit-writer.js';
import { AuthorizationService } from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { McpOAuth } from './mcp-oauth.js';

@Injectable()
export class McpSettingsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(McpOAuth) private readonly oauth: McpOAuth,
  ) {}

  async read(context: TenantContext) {
    const { organizationId } = context;
    await this.authorization.require(context, 'roles.manage');
    const grants = await this.database.client.mcpGrant.findMany({
      where: {
        organizationId,
        member: {
          organization: {
            suspendedAt: null,
            memberships: {
              some: {
                id: context.membershipId,
                userId: context.userId,
                role: {
                  permissions: {
                    some: { permission: { key: 'roles.manage' } },
                  },
                },
              },
            },
          },
        },
      },
      include: { member: { include: { user: { select: { name: true } } } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: 20,
    });
    const supportApproval = await this.supportApproval(
      this.database.client,
      context,
      'roles.manage',
    );
    return {
      resource: this.oauth.resource(organizationId),
      grants: grants.map((grant) => ({
        id: grant.id,
        label: grant.label,
        clientId: grant.clientId,
        subject: grant.subject,
        memberName: grant.member.user.name,
        createdAt: grant.createdAt.toISOString(),
        active: grant.issuer === this.config.MCP_OAUTH?.issuer,
      })),
      supportConfigured: Boolean(this.supportConfig(organizationId)),
      supportApproved: Boolean(supportApproval),
      supportEnabled: Boolean(
        supportApproval &&
        supportApproval.binding === this.supportBinding(organizationId),
      ),
    };
  }

  approve(scope: CollaborationScope, input: McpGrantInput) {
    const { organizationId, userId, membershipId } = scope.tenant;
    return this.transactions.run(scope, 'roles.manage', async (tx) => {
      const provider = this.config.MCP_OAUTH;
      if (!provider) throw new NotFoundException();
      if ((await tx.mcpGrant.count({ where: { organizationId } })) >= 20)
        throw new ConflictException(
          'The workspace reached its MCP connection limit.',
        );
      const grant = await tx.mcpGrant.findFirst({
        where: {
          organizationId,
          issuer: provider.issuer,
          clientId: input.clientId,
          subject: input.subject,
        },
        select: { id: true },
      });
      if (grant)
        throw new ConflictException(
          'This OAuth identity already has a workspace connection.',
        );
      const { id } = await tx.mcpGrant.create({
        data: {
          organizationId,
          userId,
          membershipId,
          issuer: provider.issuer,
          ...input,
        },
        select: { id: true },
      });
      await writeAudit(tx, {
        organizationId,
        actorUserId: userId,
        action: 'mcp.connection_approved',
        resourceId: id,
        resourceLabel: 'MCP connection',
      });
      return { ok: true as const };
    });
  }

  revoke(scope: CollaborationScope, id: string) {
    const { organizationId, userId } = scope.tenant;
    return this.transactions.run(scope, 'roles.manage', async (tx) => {
      const { count } = await tx.mcpGrant.deleteMany({
        where: { organizationId, id },
      });
      if (!count) throw new NotFoundException();
      await writeAudit(tx, {
        organizationId,
        actorUserId: userId,
        action: 'mcp.connection_revoked',
        resourceId: id,
        resourceLabel: 'MCP connection',
      });
      return { ok: true as const };
    });
  }

  setSupport(scope: CollaborationScope, enabled: boolean) {
    const { organizationId, userId } = scope.tenant;
    return this.transactions.run(scope, 'roles.manage', async (tx) => {
      const binding = this.supportBinding(organizationId);
      const prior = await tx.mcpSupportApproval.findUnique({
        where: { organizationId },
      });
      if (enabled) {
        if (!binding) throw new NotFoundException();
        if (binding === prior?.binding) return { ok: true as const };
        await tx.mcpSupportApproval.upsert({
          where: { organizationId },
          create: { organizationId, binding },
          update: { binding },
        });
      } else {
        if (!prior) return { ok: true as const };
        await tx.mcpSupportApproval.delete({ where: { organizationId } });
      }
      await writeAudit(tx, {
        organizationId,
        actorUserId: userId,
        action: enabled ? 'mcp.support_enabled' : 'mcp.support_disabled',
        resourceId: organizationId,
        resourceLabel: 'Support ticket connector',
      });
      return { ok: true as const };
    });
  }

  supportConfig(organizationId: string) {
    const connector = this.config.MCP_SUPPORT;
    return connector?.organizationId === organizationId ? connector : undefined;
  }

  async supportEnabled(
    db: Prisma.TransactionClient,
    context: TenantContext,
    permission: 'directory.read' | 'roles.manage',
  ) {
    const binding = this.supportBinding(context.organizationId);
    if (!binding) return false;
    return (
      (await this.supportApproval(db, context, permission))?.binding === binding
    );
  }

  private supportApproval(
    db: Prisma.TransactionClient,
    context: TenantContext,
    permission: 'directory.read' | 'roles.manage',
  ) {
    const { organizationId } = context;
    return db.mcpSupportApproval.findFirst({
      where: {
        organizationId,
        organization: {
          suspendedAt: null,
          memberships: {
            some: {
              id: context.membershipId,
              userId: context.userId,
              role: {
                permissions: { some: { permission: { key: permission } } },
              },
            },
          },
        },
      },
      select: { binding: true },
    });
  }

  private supportBinding(organizationId: string) {
    const connector = this.supportConfig(organizationId);
    return (
      connector &&
      createHmac('sha256', this.config.AUTH_SECRET)
        .update(JSON.stringify([connector.url, connector.bearerToken]))
        .digest('hex')
    );
  }
}
