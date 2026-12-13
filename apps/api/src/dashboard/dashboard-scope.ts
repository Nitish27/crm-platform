import type {
  DashboardFilters,
  DashboardForecast,
  DashboardPeriod,
  PermissionKey,
} from '@crm/contracts';
import { dayBounds } from '../activities/workspace-day.js';
import { Prisma } from '../generated/prisma/client.js';
import { salesGrants } from '../crm/sales-access.js';
import type { TenantContext } from '../organizations/organizations.repository.js';

const { sql, empty } = Prisma;
type Currency = NonNullable<DashboardForecast['currency']>;

/** The member asking, what they may read and the workspace's calendar. */
export type DashboardActor = {
  db: Prisma.TransactionClient;
  context: TenantContext;
  permissions: PermissionKey[];
  timeZone: string;
  /** The current calendar day in the workspace time zone. */
  today: string;
};
/** An actor with the filters they chose and the one currency to total. */
export type DashboardScope = DashboardActor & {
  filters: DashboardFilters;
  currency: Currency | null;
};

/**
 * The SQL form of `scopedOrganization`: the workspace is open and this member
 * holds every grant right now. Each aggregate repeats it.
 */
export function granted(
  context: TenantContext,
  grants: readonly PermissionKey[],
) {
  return sql`EXISTS (
    SELECT 1
    FROM "OrganizationMembership" member
    JOIN "Organization" workspace
      ON workspace."id" = member."organizationId"
      AND workspace."suspendedAt" IS NULL
    WHERE member."id" = ${context.membershipId}::uuid
      AND member."organizationId" = ${context.organizationId}::uuid
      AND member."userId" = ${context.userId}::uuid
      AND (
        SELECT count(*)
        FROM "RolePermission" grant_row
        JOIN "Permission" permission
          ON permission."id" = grant_row."permissionId"
        WHERE grant_row."organizationId" = member."organizationId"
          AND grant_row."roleId" = member."roleId"
          AND permission."key" IN (${Prisma.join(grants)})
      ) = ${grants.length}
  )`;
}

/** Limits records to the chosen owner and team. */
function ownedBy(
  { context, filters: { owner, teamId } }: DashboardScope,
  column: Prisma.Sql,
) {
  const person =
    owner === undefined
      ? empty
      : owner === 'unassigned'
        ? sql`AND ${column} IS NULL`
        : sql`AND ${column} = ${owner === 'mine' ? context.membershipId : owner}::uuid`;
  const team = teamId
    ? sql`AND ${column} IN (
        SELECT team_member."organizationMembershipId"
        FROM "TeamMembership" team_member
        WHERE team_member."organizationId" = ${context.organizationId}::uuid
          AND team_member."teamId" = ${teamId}::uuid
          AND ${granted(context, ['teams.read'])}
      )`
    : empty;
  return sql`${person} ${team}`;
}

/** Deals `d` with their stage `s`, in one currency and the current filters. */
export function dealsFrom(scope: DashboardScope) {
  const { context, filters, currency } = scope;
  return sql`
    FROM "Deal" d
    JOIN "SalesStage" s
      ON s."organizationId" = d."organizationId"
      AND s."pipelineId" = d."pipelineId"
      AND s."id" = d."stageId"
    WHERE d."organizationId" = ${context.organizationId}::uuid
      AND ${granted(context, salesGrants)}
      AND d."currency" = ${currency ?? ''}
      ${filters.pipelineId ? sql`AND d."pipelineId" = ${filters.pipelineId}::uuid` : empty}
      ${ownedBy(scope, sql`d."ownerMembershipId"`)}`;
}

/** Leads `l` created in a period. */
export function leadsFrom(scope: DashboardScope, period: DashboardPeriod) {
  const { gte, lt } = instants(scope, period);
  return sql`
    FROM "Lead" l
    WHERE l."organizationId" = ${scope.context.organizationId}::uuid
      AND ${granted(scope.context, ['leads.read'])}
      AND l."createdAt" >= ${gte} AND l."createdAt" < ${lt}
      ${ownedBy(scope, sql`l."ownerMembershipId"`)}`;
}

/** Tasks `a` on records this member can open, for the chosen assignee. */
export function tasksFrom(scope: DashboardScope) {
  const { context } = scope;
  const on = (column: string, ...grants: PermissionKey[]) =>
    sql`(a.${Prisma.raw(`"${column}"`)} IS NOT NULL AND ${granted(context, grants)})`;
  return sql`
    FROM "RecordActivity" a
    WHERE a."organizationId" = ${context.organizationId}::uuid
      AND ${granted(context, ['activities.read'])}
      AND a."kind" = 'TASK'
      AND (
        ${on('leadId', 'leads.read')}
        OR ${on('contactId', 'contacts.read')}
        OR ${on('companyId', 'companies.read')}
        OR ${on('dealId', 'deals.read', 'pipelines.read')}
      )
      ${ownedBy(scope, sql`a."assigneeMembershipId"`)}`;
}

/** A period in workspace days as the instants it covers. */
export function instants(
  { timeZone }: Pick<DashboardScope, 'timeZone'>,
  { from, to }: DashboardPeriod,
) {
  return {
    gte: dayBounds(timeZone, from).gte,
    lt: dayBounds(timeZone, to).lt,
  };
}
export function closedIn(scope: DashboardScope, period: DashboardPeriod) {
  const { gte, lt } = instants(scope, period);
  return sql`AND d."closedAt" >= ${gte} AND d."closedAt" < ${lt}`;
}
/** Expected close dates are plain calendar days, so no time zone applies. */
export const expectedIn = ({ from, to }: DashboardPeriod) =>
  sql`AND d."expectedCloseDate" BETWEEN ${from}::date AND ${to}::date`;

/** Whether the contact a lead became has a deal, or a won deal. */
export function leadDeal(context: TenantContext, won: boolean) {
  return sql`EXISTS (
    SELECT 1
    FROM "Deal" lead_deal
    JOIN "SalesStage" lead_stage
      ON lead_stage."organizationId" = lead_deal."organizationId"
      AND lead_stage."pipelineId" = lead_deal."pipelineId"
      AND lead_stage."id" = lead_deal."stageId"
    WHERE lead_deal."organizationId" = l."organizationId"
      AND lead_deal."contactId" = l."convertedContactId"
      AND l."status" = 'CONVERTED'
      AND ${granted(context, salesGrants)}
      ${won ? sql`AND lead_stage."kind" = 'WON'` : empty}
  )`;
}

/** Each lead step includes every later one, so counts can only fall. */
export function leadStep(
  context: TenantContext,
  step:
    'created' | 'worked' | 'qualified' | 'converted' | 'with_deal' | 'won_lead',
) {
  switch (step) {
    case 'created':
      return sql`TRUE`;
    case 'worked':
      return sql`l."status" <> 'NEW'`;
    case 'qualified':
      return sql`l."status" IN ('QUALIFIED', 'CONVERTED')`;
    case 'converted':
      return sql`l."status" = 'CONVERTED'`;
    case 'with_deal':
      return leadDeal(context, false);
    case 'won_lead':
      return leadDeal(context, true);
  }
}
/** Sources are free text, so letter case and outer spaces do not split them. */
export const sourceKey = sql`lower(btrim(l."source"))`;

const zero = new Prisma.Decimal(0);
export const decimal = (value: string | null) =>
  value === null ? zero : new Prisma.Decimal(value);
export const total = (values: (string | null)[]) =>
  values.reduce((sum, value) => sum.plus(decimal(value)), zero);
/** A percentage with one decimal, or null when there is nothing to divide by. */
export const percent = (part: number, whole: number) =>
  whole ? Math.round((part * 1000) / whole) / 10 : null;
export const days = (seconds: number, records: number) =>
  records ? Math.round((seconds / records / 86_400) * 10) / 10 : null;
