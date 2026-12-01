import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { LeadQuery } from '@crm/contracts';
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
import { invalidCursor } from './crm-records.js';
import { leadResult, presentLeads } from './leads.presenter.js';
import { ownerPredicate } from './record-owners.js';

const scope = (context: TenantContext) => ({
  organizationId: context.organizationId,
  organization: scopedOrganization(context, 'leads.read'),
});

@Injectable()
export class LeadsRepository {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}

  async list(context: TenantContext, query: LeadQuery) {
    await this.authorization.require(context, 'leads.read');
    const db = this.database.client;
    const where: Prisma.LeadWhereInput = {
      ...scope(context),
      ...ownerPredicate(context, query.owner),
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            AND: query.q.split(/\s+/).map((word) => ({
              OR: [
                'firstName',
                'lastName',
                'email',
                'companyName',
                'source',
              ].map((field) => ({
                [field]: { contains: word, mode: 'insensitive' },
              })),
            })),
          }
        : {}),
    };
    const cursor = query.cursor
      ? await db.lead.findFirst({
          where: { ...where, id: query.cursor },
          select: { id: true, createdAt: true },
        })
      : null;
    if (query.cursor && !cursor) throw invalidCursor();
    const [total, rows] = await Promise.all([
      db.lead.count({ where }),
      db.lead.findMany({
        where: { AND: [where, afterCursor(cursor)] },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: query.limit + 1,
      }),
    ]);
    return {
      total,
      nextCursor: pageCursor(rows, query.limit),
      leads: await presentLeads(db, context, rows.slice(0, query.limit)),
    };
  }

  async detail(context: TenantContext, id: string) {
    await this.authorization.require(context, 'leads.read');
    const db = this.database.client;
    const row = await db.lead.findFirst({ where: { ...scope(context), id } });
    if (!row) throw new NotFoundException();
    return leadResult(db, context, row);
  }
}
