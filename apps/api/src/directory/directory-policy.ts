import {
  DIRECTORY_KINDS,
  type DirectoryKind,
  type PermissionKey,
} from '@crm/contracts';
import type { AuthorizationService } from '../authorization/authorization.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { DIRECTORY_RESOURCES } from './directory-records.js';

export function readableDirectoryKinds(permissions: PermissionKey[]) {
  return DIRECTORY_KINDS.filter(
    (kind) =>
      permissions.includes(`${DIRECTORY_RESOURCES[kind]}.read`) &&
      (kind !== 'deal' || permissions.includes('pipelines.read')),
  );
}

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
