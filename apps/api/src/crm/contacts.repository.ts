import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ContactQuery } from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  AuthorizationService,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import {
  afterCursor,
  pageCursor,
} from '../collaboration/collaboration.repository.js';
import { invalidCursor, presentContact } from './crm-records.js';
import { ownerFor, ownerPredicate, ownersFor } from './record-owners.js';

const scope = (context: TenantContext) => ({
  organizationId: context.organizationId,
  organization: scopedOrganization(context, 'contacts.read'),
});
export const readableCompanies = (context: TenantContext) => ({
  organizationId: context.organizationId,
  organization: scopedOrganization(context, 'companies.read'),
});
const companySummary = { id: true, name: true } satisfies Prisma.CompanySelect;

@Injectable()
export class ContactsRepository {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}
  async list(context: TenantContext, query: ContactQuery) {
    await this.authorization.require(context, 'contacts.read');
    const db = this.database.client;
    if (
      query.companyId &&
      !(await db.company.findFirst({
        where: { ...readableCompanies(context), id: query.companyId },
        select: { id: true },
      }))
    )
      throw new NotFoundException();
    const companyFilter = query.companyId
      ? {
          companyId: query.companyId,
          company: readableCompanies(context),
        }
      : {};
    const search: Prisma.ContactWhereInput = query.q
      ? {
          AND: query.q.split(/\s+/).map((word) => ({
            OR: [
              { firstName: { contains: word, mode: 'insensitive' } },
              { lastName: { contains: word, mode: 'insensitive' } },
              { email: { contains: word, mode: 'insensitive' } },
              { title: { contains: word, mode: 'insensitive' } },
            ],
          })),
        }
      : {};
    const where = {
      ...scope(context),
      ...companyFilter,
      ...ownerPredicate(context, query.owner),
      ...search,
    };
    const cursor = query.cursor
      ? await db.contact.findFirst({ where: { ...where, id: query.cursor } })
      : null;
    if (query.cursor && !cursor) throw invalidCursor();
    const [total, rows] = await Promise.all([
      db.contact.count({ where }),
      db.contact.findMany({
        where: { AND: [where, afterCursor(cursor)] },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: query.limit + 1,
      }),
    ]);
    const page = rows.slice(0, query.limit);
    const ids = [
      ...new Set(page.flatMap((row) => (row.companyId ? [row.companyId] : []))),
    ];
    const companies = ids.length
      ? await db.company.findMany({
          where: { ...readableCompanies(context), id: { in: ids } },
          select: companySummary,
        })
      : [];
    const owner = await ownersFor(db, context, page);
    const byId = new Map(companies.map((company) => [company.id, company]));
    return {
      total,
      nextCursor: pageCursor(rows, query.limit),
      contacts: page.map((row) =>
        presentContact(
          row,
          row.companyId ? (byId.get(row.companyId) ?? null) : null,
          owner(row),
        ),
      ),
    };
  }
  async detail(context: TenantContext, id: string) {
    await this.authorization.require(context, 'contacts.read');
    const db = this.database.client;
    const row = await db.contact.findFirst({
      where: { ...scope(context), id },
    });
    if (!row) throw new NotFoundException();
    const company = row.companyId
      ? await db.company.findFirst({
          where: { ...readableCompanies(context), id: row.companyId },
          select: companySummary,
        })
      : null;
    return {
      contact: presentContact(row, company, await ownerFor(db, context, row)),
    };
  }
}
