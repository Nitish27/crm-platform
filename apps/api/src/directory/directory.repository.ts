import { Inject, Injectable } from '@nestjs/common';
import {
  MAX_CSV_EXPORT_ROWS,
  NATURAL_SEARCH_GROUP_LIMIT,
  type DirectoryKind,
  type DirectoryQuery,
  type NaturalSearchFilters,
} from '@crm/contracts';
import {
  AuthorizationService,
  roleAuthority,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import { pageCursor } from '../collaboration/collaboration.repository.js';
import { invalidCursor } from '../crm/crm-records.js';
import { ownerPredicate } from '../crm/record-owners.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  countDirectoryRows,
  findDirectoryRows,
  presentDirectoryMatch,
  presentDirectoryRows,
  readableDirectory,
  requireDirectoryRow,
  type DirectoryWhere,
} from './directory-records.js';
import { findActiveField, filterFieldValue } from './directory-fields.js';
import {
  readableDirectoryKinds,
  requireDirectoryKind,
} from './directory-policy.js';

const fields = {
  contact: ['firstName', 'lastName', 'email', 'title'],
  lead: ['firstName', 'lastName', 'email', 'companyName', 'source'],
  company: ['name', 'industry', 'website'],
  deal: ['name'],
} as const;
function searchPredicate(
  kind: DirectoryKind,
  q: string,
): Pick<DirectoryWhere, 'AND'> {
  return q
    ? {
        AND: q.split(/\s+/).map((word) => ({
          OR: fields[kind].map((field) => ({
            [field]: { contains: word, mode: 'insensitive' as const },
          })),
        })),
      }
    : {};
}
function sortRecords(kind: DirectoryKind, sort: DirectoryQuery['sort']) {
  if (sort === 'name')
    return kind === 'lead' || kind === 'contact'
      ? [
          { firstName: 'asc' as const },
          { lastName: 'asc' as const },
          { id: 'asc' as const },
        ]
      : [{ name: 'asc' as const }, { id: 'asc' as const }];
  const order = sort === 'newest' ? ('desc' as const) : ('asc' as const);
  return [{ createdAt: order }, { id: order }];
}

@Injectable()
export class DirectoryRepository {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}

  private async filters(
    context: TenantContext,
    query: DirectoryQuery,
    additional?: 'directory.export',
  ): Promise<DirectoryWhere> {
    const db = this.database.client;
    const field =
      query.fieldId && query.fieldValue
        ? await findActiveField(db, context, query.kind, query.fieldId)
        : null;
    return {
      ...readableDirectory(context, query.kind, additional),
      ...searchPredicate(query.kind, query.q),
      ...ownerPredicate(context, query.owner),
      ...(query.tag
        ? {
            recordActivities: {
              some: {
                kind: 'TAG' as const,
                title: { equals: query.tag, mode: 'insensitive' as const },
                organization: scopedOrganization(context, 'activities.read'),
              },
            },
          }
        : {}),
      ...(field && query.fieldValue
        ? {
            directoryValues: {
              path: [field.id],
              equals: filterFieldValue(field, query.fieldValue),
            },
          }
        : {}),
    };
  }

  async list(context: TenantContext, query: DirectoryQuery) {
    await requireDirectoryKind(this.authorization, context, query.kind);
    if (query.tag) await this.authorization.require(context, 'activities.read');
    const db = this.database.client;
    const where = await this.filters(context, query);
    if (
      query.cursor &&
      !(await countDirectoryRows(db, query.kind, {
        ...where,
        id: query.cursor,
      }))
    )
      throw invalidCursor();
    const [total, rows] = await Promise.all([
      countDirectoryRows(db, query.kind, where),
      findDirectoryRows(db, query.kind, {
        where,
        take: query.limit + 1,
        orderBy: sortRecords(query.kind, query.sort),
        ...(query.cursor
          ? {
              cursor: {
                organizationId_id: {
                  organizationId: context.organizationId,
                  id: query.cursor,
                },
              },
              skip: 1,
            }
          : {}),
      }),
    ]);
    return {
      total,
      nextCursor: pageCursor(rows, query.limit),
      records: await presentDirectoryRows(
        db,
        context,
        query.kind,
        rows.slice(0, query.limit),
      ),
    };
  }

  async record(context: TenantContext, kind: DirectoryKind, id: string) {
    await requireDirectoryKind(this.authorization, context, kind);
    const db = this.database.client;
    const row = await requireDirectoryRow(db, context, kind, id);
    const [record] = await presentDirectoryRows(db, context, kind, [row]);
    return { record: record! };
  }

  async search(context: TenantContext, q: string) {
    const member = await this.authorization.require(context, 'directory.read');
    const { permissions } = roleAuthority(member.role);
    const db = this.database.client;
    const groups = await Promise.all(
      readableDirectoryKinds(permissions).map(async (kind) => {
        const rows = await findDirectoryRows(db, kind, {
          where: {
            ...readableDirectory(context, kind),
            ...searchPredicate(kind, q),
          },
          take: 5,
          orderBy: sortRecords(kind, 'name'),
        });
        return presentDirectoryRows(db, context, kind, rows);
      }),
    );
    return { records: groups.flat() };
  }

  async searchByFilters(
    db: Prisma.TransactionClient,
    context: TenantContext,
    kinds: DirectoryKind[],
    filters: NaturalSearchFilters,
  ) {
    const keywords = (filters.keywords ?? '').replace(/[\\%_]/g, '\\$&');
    const groups = await Promise.all(
      kinds.map(async (kind) => {
        const where: DirectoryWhere = {
          ...readableDirectory(context, kind),
          ...searchPredicate(kind, keywords),
          ...ownerPredicate(context, filters.owner ?? undefined),
        };
        if (kind === 'lead' && filters.leadStatus)
          where.status = filters.leadStatus;
        if (kind === 'deal') {
          if (filters.dealStatus) where.stage = { kind: filters.dealStatus };
          if (filters.closeFrom || filters.closeThrough)
            where.expectedCloseDate = {
              ...(filters.closeFrom && { gte: new Date(filters.closeFrom) }),
              ...(filters.closeThrough && {
                lte: new Date(filters.closeThrough),
              }),
            };
        }
        const rows = await findDirectoryRows(db, kind, {
          where,
          orderBy: sortRecords(kind, filters.sort),
          take: NATURAL_SEARCH_GROUP_LIMIT + 1,
        });
        return { kind, rows };
      }),
    );
    return {
      filters,
      records: groups.flatMap(({ kind, rows }) =>
        rows
          .slice(0, NATURAL_SEARCH_GROUP_LIMIT)
          .map((row) => presentDirectoryMatch(kind, row)),
      ),
      hasMore: groups.some(
        ({ rows }) => rows.length > NATURAL_SEARCH_GROUP_LIMIT,
      ),
    };
  }

  async exportRows(context: TenantContext, query: DirectoryQuery) {
    await requireDirectoryKind(this.authorization, context, query.kind);
    await this.authorization.require(context, 'directory.export');
    if (query.tag) await this.authorization.require(context, 'activities.read');
    const where = await this.filters(context, query, 'directory.export');
    const db = this.database.client;
    const rows = await findDirectoryRows(db, query.kind, {
      where,
      take: MAX_CSV_EXPORT_ROWS + 1,
      orderBy: sortRecords(query.kind, query.sort),
    });
    const companyIds = rows.flatMap((row) =>
      'companyId' in row && row.companyId ? [row.companyId] : [],
    );
    const contactIds = rows.flatMap((row) =>
      'contactId' in row && row.contactId ? [row.contactId] : [],
    );
    const { organizationId } = context;
    const [companies, contacts] = await Promise.all([
      companyIds.length
        ? db.company.findMany({
            where: {
              organizationId,
              id: { in: companyIds },
              organization: scopedOrganization(context, 'companies.read'),
            },
            select: { id: true },
          })
        : [],
      contactIds.length
        ? db.contact.findMany({
            where: {
              organizationId,
              id: { in: contactIds },
              organization: scopedOrganization(context, 'contacts.read'),
            },
            select: { id: true },
          })
        : [],
    ]);
    return {
      rows,
      companies: new Set(companies.map(({ id }) => id)),
      contacts: new Set(contacts.map(({ id }) => id)),
    };
  }
}
