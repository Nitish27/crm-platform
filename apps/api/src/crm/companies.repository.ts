import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { CompanyQuery } from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  AuthorizationService,
  roleAuthority,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import {
  afterCursor,
  pageCursor,
} from '../collaboration/collaboration.repository.js';
import { invalidCursor, presentCompany } from './crm-records.js';
import { ownerFor, ownerPredicate, ownersFor } from './record-owners.js';

const scope = (context: TenantContext) => ({
  organizationId: context.organizationId,
  organization: scopedOrganization(context, 'companies.read'),
});
const contactCount = (context: TenantContext) =>
  ({
    _count: {
      select: {
        contacts: {
          where: { organization: scopedOrganization(context, 'contacts.read') },
        },
      },
    },
  }) satisfies Prisma.CompanyInclude;

@Injectable()
export class CompaniesRepository {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}
  async list(context: TenantContext, query: CompanyQuery) {
    const actor = await this.authorization.require(context, 'companies.read');
    const canCount = roleAuthority(actor.role).permissions.includes(
      'contacts.read',
    );
    const db = this.database.client.company;
    const where: Prisma.CompanyWhereInput = {
      ...scope(context),
      ...ownerPredicate(context, query.owner),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { industry: { contains: query.q, mode: 'insensitive' } },
              { website: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const cursor = query.cursor
      ? await db.findFirst({ where: { ...where, id: query.cursor } })
      : null;
    if (query.cursor && !cursor) throw invalidCursor();
    const [total, rows] = await Promise.all([
      db.count({ where }),
      db.findMany({
        where: { AND: [where, afterCursor(cursor)] },
        include: contactCount(context),
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: query.limit + 1,
      }),
    ]);
    const page = rows.slice(0, query.limit);
    const owner = await ownersFor(this.database.client, context, page);
    return {
      total,
      nextCursor: pageCursor(rows, query.limit),
      companies: page.map((row) =>
        presentCompany(row, canCount ? row._count.contacts : null, owner(row)),
      ),
    };
  }
  async detail(context: TenantContext, id: string) {
    const actor = await this.authorization.require(context, 'companies.read');
    const row = await this.database.client.company.findFirst({
      where: { ...scope(context), id },
      include: contactCount(context),
    });
    if (!row) throw new NotFoundException();
    return {
      company: presentCompany(
        row,
        roleAuthority(actor.role).permissions.includes('contacts.read')
          ? row._count.contacts
          : null,
        await ownerFor(this.database.client, context, row),
      ),
    };
  }
}
