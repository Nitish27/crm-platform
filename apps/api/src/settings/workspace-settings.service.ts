import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  formattingLocaleSchema,
  type WorkspaceSettingsInput,
} from '@crm/contracts';
import { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  AuthorizationService,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { OrganizationError } from '../organizations/organization-error.js';
import { SettingsError } from './settings-error.js';
import { writeAudit } from '../audit/audit-writer.js';

@Injectable()
export class WorkspaceSettingsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
  ) {}
  async read(
    context: TenantContext,
    tx: Pick<
      Prisma.TransactionClient,
      'organization' | 'organizationMembership'
    > = this.database.client,
    permission:
      'organization.read' | 'organization.update' = 'organization.read',
  ) {
    await this.authorization.require(context, permission, tx);
    const row = await tx.organization.findFirst({
      where: scopedOrganization(context, permission),
      include: { setting: true },
    });
    if (!row) throw new NotFoundException();
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      timeZone: row.setting?.timeZone ?? 'UTC',
      defaultLocale:
        formattingLocaleSchema.safeParse(row.setting?.defaultLocale).data ??
        'en',
      revision: row.setting?.revision ?? 0,
      reviewedAt: row.setting?.reviewedAt?.toISOString() ?? null,
    };
  }
  async update(scope: CollaborationScope, input: WorkspaceSettingsInput) {
    try {
      return await this.transactions.run(
        scope,
        'organization.update',
        async (tx) => {
          const current = await this.read(
            scope.tenant,
            tx,
            'organization.update',
          );
          if (current.revision !== input.revision) throw new SettingsError();
          const fields = (
            ['name', 'slug', 'timeZone', 'defaultLocale'] as const
          ).filter((key) => current[key] !== input[key]);
          await tx.organization.updateMany({
            where: scopedOrganization(scope.tenant, 'organization.update'),
            data: { name: input.name, slug: input.slug },
          });
          await tx.organizationSetting.upsert({
            where: { organizationId: scope.tenant.organizationId },
            create: {
              organizationId: scope.tenant.organizationId,
              timeZone: input.timeZone,
              defaultLocale: input.defaultLocale,
              revision: 1,
              reviewedAt: new Date(),
            },
            update: {
              timeZone: input.timeZone,
              defaultLocale: input.defaultLocale,
              revision: { increment: 1 },
              reviewedAt: new Date(),
            },
          });
          if (fields.length || !current.reviewedAt)
            await writeAudit(tx, {
              organizationId: scope.tenant.organizationId,
              actorUserId: scope.account.userId,
              action: fields.length
                ? 'workspace.updated'
                : 'workspace.settings_reviewed',
              resourceId: scope.tenant.organizationId,
              resourceLabel: input.name,
              metadata: {
                fields: fields.length ? fields : ['workspaceReviewed'],
              },
            });
          return this.read(scope.tenant, tx, 'organization.update');
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new OrganizationError('SLUG_UNAVAILABLE');
      throw error;
    }
  }
}
