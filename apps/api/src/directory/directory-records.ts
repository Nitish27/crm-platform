import { NotFoundException } from '@nestjs/common';
import {
  directoryFieldValuesSchema,
  type DirectoryKind,
  type DirectoryRecord,
  type NaturalSearchRecord,
} from '@crm/contracts';
import { scopedOrganization } from '../authorization/authorization.service.js';
import { ownersFor } from '../crm/record-owners.js';
import type {
  Company,
  Contact,
  Deal,
  Lead,
  Prisma,
} from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';

export const DIRECTORY_RESOURCES = {
  lead: 'leads',
  contact: 'contacts',
  company: 'companies',
  deal: 'deals',
} as const;
export const PARENT_IDS = {
  lead: 'leadId',
  contact: 'contactId',
  company: 'companyId',
  deal: 'dealId',
} as const;
type Row = Lead | Contact | Company | Deal;
type SearchField = { equals?: string; contains?: string; mode: 'insensitive' };
export type DirectoryWhere = {
  organizationId?: string;
  organization?: Prisma.OrganizationWhereInput;
  id?: string | { not: string };
  ownerMembershipId?: string | null;
  companyId?: string | null;
  pipelineId?: string;
  status?: NonNullable<Prisma.LeadWhereInput['status']>;
  stage?: NonNullable<Prisma.DealWhereInput['stage']>;
  expectedCloseDate?: NonNullable<Prisma.DealWhereInput['expectedCloseDate']>;
  name?: SearchField;
  email?: SearchField;
  AND?: DirectoryWhere[];
  OR?: DirectoryWhere[];
  recordActivities?: { some: Prisma.RecordActivityWhereInput };
  directoryValues?: { path: string[]; equals: string | number | boolean };
};
type SharedOrder = {
  id?: Prisma.SortOrder;
  name?: Prisma.SortOrder;
  firstName?: Prisma.SortOrder;
  lastName?: Prisma.SortOrder;
  createdAt?: Prisma.SortOrder;
};
type Options = {
  where: DirectoryWhere;
  take: number;
  orderBy: SharedOrder[];
  cursor?: { organizationId_id: { organizationId: string; id: string } };
  skip?: number;
};

export function readableDirectory(
  context: TenantContext,
  kind: DirectoryKind,
  additional?: 'directory.export',
): DirectoryWhere {
  return {
    organizationId: context.organizationId,
    organization: {
      AND: [
        scopedOrganization(context, 'directory.read'),
        ...(additional ? [scopedOrganization(context, additional)] : []),
        scopedOrganization(context, `${DIRECTORY_RESOURCES[kind]}.read`),
        ...(kind === 'deal'
          ? [scopedOrganization(context, 'pipelines.read')]
          : []),
      ],
    },
  };
}
export function findDirectoryRows(
  db: Prisma.TransactionClient,
  kind: DirectoryKind,
  args: Options,
): Promise<Row[]> {
  switch (kind) {
    case 'lead':
      return db.lead.findMany(args);
    case 'contact':
      return db.contact.findMany(args);
    case 'company':
      return db.company.findMany(args);
    case 'deal':
      return db.deal.findMany(args);
  }
}
export function countDirectoryRows(
  db: Prisma.TransactionClient,
  kind: DirectoryKind,
  where: DirectoryWhere,
) {
  switch (kind) {
    case 'lead':
      return db.lead.count({ where });
    case 'contact':
      return db.contact.count({ where });
    case 'company':
      return db.company.count({ where });
    case 'deal':
      return db.deal.count({ where });
  }
}
export async function requireDirectoryRow(
  db: Prisma.TransactionClient,
  context: TenantContext,
  kind: DirectoryKind,
  id: string,
) {
  const [row] = await findDirectoryRows(db, kind, {
    where: { ...readableDirectory(context, kind), id },
    take: 1,
    orderBy: [],
  });
  if (!row) throw new NotFoundException();
  return row;
}
export function readDirectoryValues(row: Row) {
  const parsed = directoryFieldValuesSchema.safeParse(row.directoryValues);
  return parsed.success ? parsed.data : {};
}
export function presentDirectoryMatch(
  kind: DirectoryKind,
  row: Row,
): NaturalSearchRecord {
  return {
    id: row.id,
    kind,
    name:
      'firstName' in row
        ? [row.firstName, row.lastName].filter(Boolean).join(' ')
        : row.name,
    summary:
      'email' in row
        ? [row.email, 'status' in row ? row.status : '']
            .filter(Boolean)
            .join(' · ')
        : 'industry' in row
          ? row.industry
          : row.amount
            ? `${row.currency} ${row.amount.toFixed(2)}`
            : '',
  };
}
export async function presentDirectoryRows(
  db: Prisma.TransactionClient,
  context: TenantContext,
  kind: DirectoryKind,
  rows: Row[],
): Promise<DirectoryRecord[]> {
  const owner = await ownersFor(db, context, rows);
  const fields = await db.directoryField.findMany({
    where: {
      organizationId: context.organizationId,
      kind,
      archivedAt: null,
      organization: scopedOrganization(context, 'directory.read'),
    },
    select: { id: true },
  });
  const active = new Set(fields.map(({ id }) => id));
  return rows.map((row) => ({
    ...presentDirectoryMatch(kind, row),
    revision: row.revision,
    locked: 'status' in row && row.status === 'CONVERTED',
    owner: owner(row),
    createdAt: row.createdAt.toISOString(),
    values: Object.fromEntries(
      Object.entries(readDirectoryValues(row)).filter(([id]) => active.has(id)),
    ),
  }));
}
export function writeDirectoryRow(
  db: Prisma.TransactionClient,
  kind: DirectoryKind,
  organizationId: string,
  id: string,
  data: {
    directoryValues?: Prisma.InputJsonObject;
    ownerMembershipId?: string | null;
  },
) {
  const where = { organizationId_id: { organizationId, id } };
  const update = { ...data, revision: { increment: 1 } };
  switch (kind) {
    case 'lead':
      return db.lead.update({ where, data: update });
    case 'contact':
      return db.contact.update({ where, data: update });
    case 'company':
      return db.company.update({ where, data: update });
    case 'deal':
      return db.deal.update({ where, data: update });
  }
}
