import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { PermissionKey } from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import { lockAccount } from '../auth/auth-transactions.js';
import {
  SessionService,
  type SessionContext,
} from '../auth/session.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { AuthorizationService } from './authorization.service.js';

export type CollaborationScope = {
  account: SessionContext;
  tenant: TenantContext;
};
export async function lockOrganization(
  tx: Prisma.TransactionClient,
  organizationId: string,
) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId}::uuid FOR UPDATE`;
  if (!rows.length) throw new NotFoundException();
}
@Injectable()
export class CollaborationTransactions {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}
  async run<T>(
    scope: CollaborationScope,
    permission: PermissionKey,
    action: (
      tx: Prisma.TransactionClient,
      actor: Awaited<ReturnType<AuthorizationService['require']>>,
    ) => Promise<T>,
  ): Promise<T> {
    return this.database.client.$transaction(async (tx) => {
      await lockAccount(tx, scope.account.userId);
      await lockOrganization(tx, scope.tenant.organizationId);
      await this.sessions.assertActive(tx, scope.account);
      const actor = await this.authorization.require(
        scope.tenant,
        permission,
        tx,
      );
      return action(tx, actor);
    });
  }
}
