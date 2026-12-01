import type { DirectoryKind } from '@crm/contracts';
import type { AuthorizationService } from '../authorization/authorization.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { DIRECTORY_RESOURCES } from './directory-records.js';

export async function requireDirectoryKind(
  auth: AuthorizationService,
  context: TenantContext,
  kind: DirectoryKind,
  tx?: Prisma.TransactionClient,
) {
  await auth.require(context, 'directory.read', tx);
  await auth.require(context, `${DIRECTORY_RESOURCES[kind]}.read`, tx);
  if (kind === 'deal') await auth.require(context, 'pipelines.read', tx);
}
