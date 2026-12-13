import { NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { CrmErrorCode, DirectoryField } from '@crm/contracts';
import { scopedOrganization } from '../authorization/authorization.service.js';
import { SafeProblem } from '../common/safe-problem.js';
import type {
  DirectoryField as FieldRow,
  Prisma,
} from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';

export function presentField({
  id,
  name,
  type,
  kind,
  options,
  revision,
  archivedAt,
}: FieldRow): DirectoryField {
  return {
    id,
    name,
    type,
    kind,
    options,
    revision,
    archived: Boolean(archivedAt),
  };
}
export async function findActiveField(
  db: Prisma.TransactionClient,
  tenant: TenantContext,
  kind: FieldRow['kind'],
  id: string,
) {
  const field = await db.directoryField.findFirst({
    where: {
      id,
      organizationId: tenant.organizationId,
      kind,
      archivedAt: null,
      organization: scopedOrganization(tenant, 'directory.read'),
    },
  });
  if (!field) throw new NotFoundException();
  return field;
}
export function validateFieldValue(
  field: Pick<FieldRow, 'type' | 'options'>,
  value: string | number | boolean,
) {
  const valid =
    field.type === 'text'
      ? typeof value === 'string'
      : field.type === 'number'
        ? typeof value === 'number' &&
          Number.isFinite(value) &&
          Math.abs(value) <= 1e12
        : field.type === 'boolean'
          ? typeof value === 'boolean'
          : field.type === 'date'
            ? typeof value === 'string' && z.iso.date().safeParse(value).success
            : typeof value === 'string' && field.options.includes(value);
  if (!valid)
    throw new SafeProblem<CrmErrorCode>(
      'DIRECTORY_VALUE_INVALID',
      400,
      'Enter a value that matches the custom field type.',
    );
  return value;
}
export function filterFieldValue(field: FieldRow, value: string) {
  const parsed =
    field.type === 'number'
      ? Number(value)
      : field.type === 'boolean'
        ? value === 'true'
          ? true
          : value === 'false'
            ? false
            : value
        : value;
  return validateFieldValue(field, parsed);
}
