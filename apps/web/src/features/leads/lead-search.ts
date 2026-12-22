import { z } from 'zod';
import {
  crmOwnerFilterSchema,
  leadListViewSchema,
  leadQueueSchema,
  leadSortSchema,
  leadStatusSchema,
  type LeadListView,
  type LeadQueue,
  type LeadSort,
  type LeadStatus,
} from '@crm/contracts';

const fields = {
  view: leadListViewSchema,
  queue: leadQueueSchema,
  sort: leadSortSchema,
  layout: z.enum(['list', 'board']),
  /** A status filter, as Home links with. */
  status: leadStatusSchema,
  /** The lead whose drawer is open. */
  lead: z.uuid(),
};
type Fields = { [Key in keyof typeof fields]: z.infer<(typeof fields)[Key]> };
/** What the address says. Anything left out takes its default. */
export type LeadSearch = Partial<Fields>;
export type LeadLayout = Fields['layout'];
export type LeadPageState = {
  view: LeadListView;
  sort: LeadSort;
  layout: LeadLayout;
  queue?: LeadQueue;
  status?: LeadStatus;
  lead?: string;
};

/**
 * Reads the address and leaves out anything this page does not understand.
 * Older links say `owner=mine` or `owner=unassigned`; those become views.
 */
export function parseLeadSearch(search: Record<string, unknown>): LeadSearch {
  const parsed: LeadSearch = Object.fromEntries(
    Object.entries(fields).flatMap(([name, schema]) => {
      const value = schema.safeParse(search[name]);
      return value.success ? [[name, value.data]] : [];
    }),
  );
  const owner = crmOwnerFilterSchema.safeParse(search.owner);
  return owner.success && !parsed.view
    ? { view: owner.data, ...parsed }
    : parsed;
}

export function resolveLeadSearch({
  view = 'mine',
  sort = 'attention',
  layout = 'list',
  queue,
  status,
  lead,
}: LeadSearch): LeadPageState {
  return {
    view,
    sort,
    layout,
    ...(queue ? { queue } : {}),
    ...(status ? { status } : {}),
    ...(lead ? { lead } : {}),
  };
}
