import {
  DASHBOARD_DEAL_SETS,
  DASHBOARD_RECORDS_LIMIT,
  type DashboardLeadSet,
  type DashboardRecords,
  type DashboardRecordSet,
  type DashboardRecordsQuery,
} from '@crm/contracts';
import { scopedOrganization } from '../authorization/authorization.service.js';
import { dealLocation, presentDeals } from '../crm/deals.presenter.js';
import { readableDeal } from '../crm/deals.repository.js';
import { presentLeads } from '../crm/leads.presenter.js';
import { Prisma } from '../generated/prisma/client.js';
import { forecastPeriod, resolvePeriod } from './dashboard-period.js';
import {
  closedIn,
  dealsFrom,
  expectedIn,
  leadStep,
  leadsFrom,
  sourceKey,
  type DashboardScope,
} from './dashboard-scope.js';

const { sql, empty } = Prisma;
type DealSet = (typeof DASHBOARD_DEAL_SETS)[number];
export const isDealSet = (set: DashboardRecordSet): set is DealSet =>
  DASHBOARD_DEAL_SETS.some((key) => key === set);

function dealSet(
  scope: DashboardScope,
  set: DealSet,
  query: DashboardRecordsQuery,
) {
  const stage = query.stageId
    ? sql`AND d."stageId" = ${query.stageId}::uuid`
    : empty;
  const from = dealsFrom(scope);
  switch (set) {
    case 'won':
    case 'lost':
      return {
        from: sql`${from} ${stage}
          AND s."kind" = ${set === 'won' ? sql`'WON'` : sql`'LOST'`}
          ${closedIn(scope, resolvePeriod(query, scope.today))}`,
        order: sql`d."closedAt" DESC`,
      };
    case 'open':
      return {
        from: sql`${from} ${stage} AND s."kind" = 'OPEN'`,
        order: sql`d."amount" DESC NULLS LAST`,
      };
    case 'forecast':
      return {
        from: sql`${from} ${stage}
          AND s."kind" = 'OPEN'
          ${expectedIn(forecastPeriod(query.horizon, scope.today))}`,
        order: sql`d."expectedCloseDate" ASC`,
      };
  }
}

function leadSet(
  scope: DashboardScope,
  set: DashboardLeadSet,
  query: DashboardRecordsQuery,
) {
  const source =
    query.source === undefined
      ? empty
      : sql`AND ${sourceKey} = lower(btrim(${query.source}))`;
  return {
    from: sql`${leadsFrom(scope, resolvePeriod(query, scope.today))}
      AND ${leadStep(scope.context, set)} ${source}`,
    order: sql`l."createdAt" DESC`,
  };
}

/** The records one dashboard number counts, found with that number's rules. */
export async function dashboardRecords(
  scope: DashboardScope,
  query: DashboardRecordsQuery,
): Promise<DashboardRecords> {
  const { db, context } = scope;
  const { set, offset } = query;
  const page = async (
    alias: Prisma.Sql,
    { from, order }: { from: Prisma.Sql; order: Prisma.Sql },
  ) => {
    const [counted, rows] = await Promise.all([
      db.$queryRaw<
        { total: number }[]
      >`SELECT count(*)::int AS "total" ${from}`,
      db.$queryRaw<{ id: string }[]>`
        SELECT ${alias}."id"::text AS "id" ${from}
        ORDER BY ${order}, ${alias}."id"
        LIMIT ${DASHBOARD_RECORDS_LIMIT} OFFSET ${offset}`,
    ]);
    const total = counted[0]?.total ?? 0;
    const ids = rows.map(({ id }) => id);
    return {
      total,
      nextOffset: offset + ids.length < total ? offset + ids.length : null,
      ids,
      inOrder: <T extends { id: string }>(records: T[]) =>
        ids.flatMap((id) => records.find((record) => record.id === id) ?? []),
    };
  };
  if (isDealSet(set)) {
    const { ids, inOrder, ...result } = await page(
      sql`d`,
      dealSet(scope, set, query),
    );
    const rows = await db.deal.findMany({
      where: { ...readableDeal(context), id: { in: ids } },
      include: dealLocation,
    });
    return {
      kind: 'deals',
      ...result,
      deals: await presentDeals(db, context, inOrder(rows)),
    };
  }
  const { ids, inOrder, ...result } = await page(
    sql`l`,
    leadSet(scope, set, query),
  );
  const rows = await db.lead.findMany({
    where: {
      organizationId: context.organizationId,
      organization: scopedOrganization(context, 'leads.read'),
      id: { in: ids },
    },
  });
  return {
    kind: 'leads',
    ...result,
    leads: await presentLeads(db, context, inOrder(rows)),
  };
}
