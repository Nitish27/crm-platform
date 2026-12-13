import {
  dashboardComparisonSchema,
  dashboardFilterSchema,
  dashboardOwnerSchema,
  dashboardQuerySchema,
  dashboardRangeSchema,
  dashboardViewSchema,
  type DashboardFilters,
  type DashboardQuery,
  type DashboardSettings,
  type DashboardView,
} from '@crm/contracts';
import { z } from 'zod';

const { currency, pipelineId, teamId } = dashboardFilterSchema.shape;
const fields = {
  view: dashboardViewSchema,
  range: dashboardRangeSchema,
  from: z.iso.date(),
  to: z.iso.date(),
  compare: dashboardComparisonSchema,
  currency,
  pipelineId,
  teamId,
  owner: dashboardOwnerSchema,
};
type Fields = {
  [Key in keyof typeof fields]: z.infer<(typeof fields)[Key]>;
};
/** Filters kept in the address, so a view can be shared and bookmarked. */
export type DashboardSearch = {
  [Key in keyof Fields]?: NonNullable<Fields[Key]>;
};

/** Reads the address and leaves out anything this page does not understand. */
export function parseSearch(search: Record<string, unknown>): DashboardSearch {
  const read = Object.entries(fields).flatMap(([name, schema]) => {
    const value = schema.safeParse(search[name]);
    return value.success && value.data !== undefined
      ? [[name, value.data] as const]
      : [];
  });
  const found = Object.fromEntries(read) as DashboardSearch;
  const { from, to, ...rest } = found;
  if (rest.range !== 'custom') return rest;
  if (dashboardQuerySchema.safeParse({ range: 'custom', from, to }).success)
    return found;
  delete rest.range;
  return rest;
}

/** The address first, then saved defaults. My work is always one's own. */
export function resolveQuery(
  search: DashboardSearch,
  settings: DashboardSettings | null,
  view: DashboardView,
): DashboardQuery {
  const { range, from, to, compare, currency, pipelineId, teamId, owner } =
    search;
  return {
    range: range ?? settings?.range ?? 'last30',
    compare: compare ?? settings?.compare ?? 'period',
    ...(range === 'custom' && from && to ? { from, to } : {}),
    ...(currency ? { currency } : {}),
    ...(pipelineId ? { pipelineId } : {}),
    ...(view === 'mine'
      ? { owner: 'mine' }
      : {
          ...(owner ? { owner } : {}),
          ...(teamId ? { teamId } : {}),
        }),
  };
}

export function filtersOf({
  currency,
  pipelineId,
  teamId,
  owner,
}: DashboardQuery): DashboardFilters {
  return {
    ...(currency ? { currency } : {}),
    ...(pipelineId ? { pipelineId } : {}),
    ...(teamId ? { teamId } : {}),
    ...(owner ? { owner } : {}),
  };
}
