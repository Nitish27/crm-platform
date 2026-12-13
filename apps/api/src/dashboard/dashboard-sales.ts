import type {
  DashboardForecast,
  DashboardHorizon,
  DashboardPeriod,
  DashboardPipeline,
  DashboardSummary,
} from '@crm/contracts';
import { scopedOrganization } from '../authorization/authorization.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { eachDay, forecastPeriod } from './dashboard-period.js';
import {
  closedIn,
  days,
  dealsFrom,
  decimal,
  expectedIn,
  percent,
  total,
  type DashboardScope,
} from './dashboard-scope.js';
import { dailyTargets } from './dashboard-targets.js';

const { sql } = Prisma;
type ClosedDay = {
  day: string;
  won: number;
  priced: number;
  amount: string;
  lost: number;
  cycleSeconds: number;
  cycleDeals: number;
};

/** Won and lost deals for each workspace day that has any. */
function closedByDay(scope: DashboardScope, period: DashboardPeriod) {
  const won = sql`s."kind" = 'WON'`;
  // A deal added as already won never moved through the pipeline.
  const measured = sql`${won} AND d."closedAt" - d."createdAt" >= interval '1 minute'`;
  return scope.db.$queryRaw<ClosedDay[]>`
    SELECT
      to_char(d."closedAt" AT TIME ZONE ${scope.timeZone}::text, 'YYYY-MM-DD') AS "day",
      (count(*) FILTER (WHERE ${won}))::int AS "won",
      (count(d."amount") FILTER (WHERE ${won}))::int AS "priced",
      coalesce(sum(d."amount") FILTER (WHERE ${won}), 0)::text AS "amount",
      (count(*) FILTER (WHERE s."kind" = 'LOST'))::int AS "lost",
      coalesce(sum(extract(epoch FROM d."closedAt" - d."createdAt")) FILTER (WHERE ${measured}), 0)::float8 AS "cycleSeconds",
      (count(*) FILTER (WHERE ${measured}))::int AS "cycleDeals"
    ${dealsFrom(scope)}
      AND s."kind" IN ('WON', 'LOST')
      ${closedIn(scope, period)}
    GROUP BY 1`;
}

const sum = (
  rows: ClosedDay[],
  key: Exclude<keyof ClosedDay, 'day' | 'amount'>,
) => rows.reduce((value, row) => value + row[key], 0);

function closedTotals(rows: ClosedDay[]) {
  const amount = total(rows.map((row) => row.amount));
  const won = sum(rows, 'won');
  const priced = sum(rows, 'priced');
  const lost = sum(rows, 'lost');
  return {
    wonAmount: amount.toFixed(2),
    wonCount: won,
    lostCount: lost,
    wonUnpriced: won - priced,
    winRate: percent(won, won + lost),
    averageAmount: priced ? amount.div(priced).toFixed(2) : null,
    cycleDays: days(sum(rows, 'cycleSeconds'), sum(rows, 'cycleDeals')),
  };
}

type OpenRow = {
  stageId: string;
  count: number;
  priced: number;
  amount: string;
  weighted: string;
  ageSeconds: number;
};
function openByStage(scope: DashboardScope, due = Prisma.empty) {
  return scope.db.$queryRaw<OpenRow[]>`
    SELECT
      d."stageId"::text AS "stageId",
      count(*)::int AS "count",
      count(d."amount")::int AS "priced",
      coalesce(sum(d."amount"), 0)::text AS "amount",
      coalesce(sum(d."amount" * s."probability" / 100), 0)::text AS "weighted",
      sum(extract(epoch FROM now() - d."createdAt"))::float8 AS "ageSeconds"
    ${dealsFrom(scope)}
      AND s."kind" = 'OPEN'
      ${due}
    GROUP BY 1`;
}
function openTotals(rows: OpenRow[]) {
  const count = rows.reduce((value, row) => value + row.count, 0);
  return {
    count,
    amount: total(rows.map((row) => row.amount)).toFixed(2),
    weighted: total(rows.map((row) => row.weighted)).toFixed(2),
    unpriced: rows.reduce((value, row) => value + row.count - row.priced, 0),
  };
}

export async function salesSummary(
  scope: DashboardScope,
  period: DashboardPeriod,
  comparison: DashboardPeriod | null,
): Promise<NonNullable<DashboardSummary['deals']>> {
  const closed = await closedByDay(scope, period);
  const previous = comparison && (await closedByDay(scope, comparison));
  const open = await openByStage(scope);
  const { target, on } = await dailyTargets(scope, period);
  const series = (range: DashboardPeriod, rows: ClosedDay[]) => {
    const byDay = new Map(rows.map((row) => [row.day, row]));
    return eachDay(range).map((date) => {
      const row = byDay.get(date);
      return {
        date,
        amount: decimal(row?.amount ?? null).toFixed(2),
        count: row?.won ?? 0,
        lost: row?.lost ?? 0,
      };
    });
  };
  return {
    current: closedTotals(closed),
    previous: previous && closedTotals(previous),
    open: openTotals(open),
    target,
    days: series(period, closed).map((day) => ({
      ...day,
      target: on(day.date)?.toFixed(2) ?? null,
    })),
    previousDays:
      comparison && previous
        ? series(comparison, previous).map(({ date, amount, count }) => ({
            date,
            amount,
            count,
          }))
        : [],
  };
}

export async function pipelineHealth(
  scope: DashboardScope,
): Promise<DashboardPipeline> {
  const { db, context, filters, currency } = scope;
  const rows = await openByStage(scope);
  const pipelines = await db.salesPipeline.findMany({
    where: {
      organizationId: context.organizationId,
      organization: scopedOrganization(context, 'pipelines.read'),
      ...(filters.pipelineId ? { id: filters.pipelineId } : {}),
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      name: true,
      stages: {
        where: { kind: 'OPEN' },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, probability: true },
      },
    },
  });
  const byStage = new Map(rows.map((row) => [row.stageId, row]));
  const totals = openTotals(rows);
  return {
    currency,
    ...totals,
    averageAgeDays: days(
      rows.reduce((value, row) => value + row.ageSeconds, 0),
      totals.count,
    ),
    stages: pipelines.flatMap(({ stages, ...pipeline }) =>
      stages.map((stage) => {
        const row = byStage.get(stage.id);
        return {
          ...stage,
          pipeline,
          count: row?.count ?? 0,
          amount: decimal(row?.amount ?? null).toFixed(2),
          weighted: decimal(row?.weighted ?? null).toFixed(2),
          averageAgeDays: row ? days(row.ageSeconds, row.count) : null,
        };
      }),
    ),
  };
}

export async function salesForecast(
  scope: DashboardScope,
  horizon: DashboardHorizon,
): Promise<DashboardForecast> {
  const period = forecastPeriod(horizon, scope.today);
  const closed = await closedByDay(scope, period);
  const open = await openByStage(scope, expectedIn(period));
  const late = await openByStage(
    scope,
    sql`AND d."expectedCloseDate" < ${period.from}::date`,
  );
  const undated = await openByStage(
    scope,
    sql`AND d."expectedCloseDate" IS NULL`,
  );
  const { target } = await dailyTargets(scope, period);
  const won = closedTotals(closed);
  const due = openTotals(open);
  const before = openTotals(late);
  const remaining =
    target.status === 'set'
      ? decimal(target.amount).minus(won.wonAmount)
      : null;
  return {
    horizon,
    period,
    today: scope.today,
    currency: scope.currency,
    target,
    won: { count: won.wonCount, amount: won.wonAmount },
    open: due,
    late: { count: before.count, amount: before.amount },
    undated: openTotals(undated).count,
    coverage: remaining?.greaterThan(0)
      ? decimal(due.amount).div(remaining).toDecimalPlaces(2).toNumber()
      : null,
  };
}
