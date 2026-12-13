import { Inject, Injectable } from '@nestjs/common';
import {
  dashboardSettingsSchema,
  type DashboardPreference,
  type DashboardPreferenceInput,
} from '@crm/contracts';
import {
  AuthorizationService,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { SettingsError } from '../settings/settings-error.js';

/** One member's own dashboard layout in one workspace. */
@Injectable()
export class DashboardPreferencesService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
  ) {}

  async read(context: TenantContext): Promise<DashboardPreference> {
    await this.authorization.require(context, 'organization.read');
    const row = await this.database.client.dashboardPreference.findFirst({
      where: {
        organizationId: context.organizationId,
        membershipId: context.membershipId,
        membership: {
          userId: context.userId,
          organization: scopedOrganization(context, 'organization.read'),
        },
      },
    });
    return {
      // A layout saved by an older version may name a widget that is gone.
      settings: dashboardSettingsSchema.safeParse(row?.settings).data ?? null,
      revision: row?.revision ?? null,
    };
  }

  save(
    scope: CollaborationScope,
    { settings, revision }: DashboardPreferenceInput,
  ): Promise<DashboardPreference> {
    return this.transactions.run(scope, 'organization.read', async (tx) => {
      const key = {
        organizationId: scope.tenant.organizationId,
        membershipId: scope.tenant.membershipId,
      };
      const where = { organizationId_membershipId: key };
      const current = await tx.dashboardPreference.findUnique({ where });
      if ((current?.revision ?? null) !== revision) throw new SettingsError();
      const row = await tx.dashboardPreference.upsert({
        where,
        create: { ...key, settings },
        update: { settings, revision: { increment: 1 } },
      });
      return { settings, revision: row.revision };
    });
  }
}
