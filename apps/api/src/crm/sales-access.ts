import {
  scopedOrganization,
  type AuthorizationService,
} from '../authorization/authorization.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';

const reportGrants = ['sales.read', 'deals.read', 'pipelines.read'] as const;

export function salesScope(context: TenantContext) {
  return {
    organizationId: context.organizationId,
    AND: reportGrants.map((grant) => ({
      organization: scopedOrganization(context, grant),
    })),
  };
}

export async function requireSalesRead(
  authorization: AuthorizationService,
  context: TenantContext,
  db?: Prisma.TransactionClient,
) {
  for (const grant of reportGrants)
    await authorization.require(context, grant, db);
}
