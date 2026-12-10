import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { DealQuery } from '@crm/contracts';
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
import { dealLocation, dealResult, presentDeals } from './deals.presenter.js';
import { ownerPredicate } from './record-owners.js';

export const readableDeal = (
  context: TenantContext,
): Prisma.DealWhereInput => ({
  organizationId: context.organizationId,
  AND: [
    { organization: scopedOrganization(context, 'deals.read') },
    { organization: scopedOrganization(context, 'pipelines.read') },
  ],
});

@Injectable()
export class DealsRepository {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}

  async list(context: TenantContext, query: DealQuery) {
    await this.authorization.require(context, 'deals.read');
    await this.authorization.require(context, 'pipelines.read');
    const db = this.database.client;
    const where: Prisma.DealWhereInput = {
      ...readableDeal(context),
      ...ownerPredicate(context, query.owner),
      ...(query.pipelineId ? { pipelineId: query.pipelineId } : {}),
      ...(query.stageId ? { stageId: query.stageId } : {}),
      ...(query.q ? { name: { contains: query.q, mode: 'insensitive' } } : {}),
    };
    const cursor = query.cursor
      ? await db.deal.findFirst({
          where: { ...where, id: query.cursor },
          select: { id: true, createdAt: true },
        })
      : null;
    if (query.cursor && !cursor) throw invalidCursor();
    const [total, rows] = await Promise.all([
      db.deal.count({ where }),
      db.deal.findMany({
        where: { AND: [where, afterCursor(cursor)] },
        include: dealLocation,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: query.limit + 1,
      }),
    ]);
    return {
      total,
      nextCursor: pageCursor(rows, query.limit),
      deals: await presentDeals(db, context, rows.slice(0, query.limit)),
    };
  }

  async detail(context: TenantContext, id: string) {
    await this.authorization.require(context, 'deals.read');
    await this.authorization.require(context, 'pipelines.read');
    const db = this.database.client;
    const row = await db.deal.findFirst({
      where: { ...readableDeal(context), id },
      include: dealLocation,
    });
    if (!row) throw new NotFoundException();
    return dealResult(db, context, row);
  }
}
