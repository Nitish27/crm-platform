import type {
  DashboardKpi,
  DashboardSettings,
  DashboardView,
  DashboardWidget,
  DashboardWidgetSize,
  PermissionKey,
  RoleKey,
} from '@crm/contracts';

const sales: PermissionKey[] = ['sales.read', 'deals.read', 'pipelines.read'];

export type LayoutItem = { id: DashboardWidget; size: DashboardWidgetSize };
type WidgetDefinition = {
  title: string;
  description: string;
  /** Every grant the widget's data needs. Any one of `any` also suffices. */
  grants: PermissionKey[];
  any?: PermissionKey[];
  sizes: DashboardWidgetSize[];
};

export const widgets: Record<DashboardWidget, WidgetDefinition> = {
  kpis: {
    title: 'Key numbers',
    description: 'Up to six totals, each with its change.',
    grants: ['organization.read'],
    any: ['sales.read', 'leads.read', 'activities.read'],
    sizes: [12],
  },
  revenue: {
    title: 'Won deals',
    description: 'Won value over time against target and the period before.',
    grants: sales,
    sizes: [6, 8, 12],
  },
  forecast: {
    title: 'Forecast',
    description: 'Won and expected value for this month or quarter.',
    grants: sales,
    sizes: [4, 6, 8],
  },
  insights: {
    title: 'What stands out',
    description: 'Short findings from fixed rules.',
    grants: sales,
    sizes: [4, 6, 8, 12],
  },
  pipeline: {
    title: 'Open pipeline',
    description: 'Open deals by stage, with value, chance and age.',
    grants: sales,
    sizes: [4, 6, 8, 12],
  },
  funnel: {
    title: 'Lead to won deal',
    description: 'One group of leads followed through every step.',
    grants: ['leads.read'],
    sizes: [4, 6, 8, 12],
  },
  sources: {
    title: 'Lead sources',
    description: 'Where leads came from and what became of them.',
    grants: ['leads.read'],
    sizes: [6, 8, 12],
  },
  attention: {
    title: 'Deals that need attention',
    description: 'Open deals with a reason to act, and the action.',
    grants: ['deals.read', 'pipelines.read'],
    sizes: [8, 12],
  },
  priorities: {
    title: 'My priorities',
    description: 'Your due tasks, today’s meetings and leads without an owner.',
    grants: ['organization.read'],
    any: ['activities.read', 'integrations.read', 'leads.read'],
    sizes: [4, 6, 8, 12],
  },
  team: {
    title: 'Team results',
    description: 'Deals, leads and tasks for each member.',
    grants: ['members.read', ...sales],
    sizes: [8, 12],
  },
  activity: {
    title: 'Recent activity',
    description: 'The latest changes you can read.',
    grants: ['organization.read'],
    any: ['audit.read', 'activities.read'],
    sizes: [4, 6, 8, 12],
  },
  people: {
    title: 'People',
    description: 'Members, teams and invitations.',
    grants: ['members.read'],
    sizes: [4, 6, 8],
  },
  setup: {
    title: 'Workspace setup',
    description: 'Setup steps and their progress.',
    grants: ['organization.read'],
    sizes: [4, 6, 8, 12],
  },
};

export const views: Record<
  DashboardView,
  { tab: string; title: string; grants: PermissionKey[] }
> = {
  overview: {
    tab: 'Overview',
    title: 'Sales overview',
    grants: ['organization.read'],
  },
  team: {
    tab: 'Team',
    title: 'Team performance',
    grants: ['members.read', ...sales],
  },
  mine: { tab: 'My work', title: 'My work', grants: ['organization.read'] },
  workspace: {
    tab: 'Workspace',
    title: 'Workspace',
    grants: ['members.invite'],
  },
};

export const defaultLayouts: Record<DashboardView, LayoutItem[]> = {
  overview: [
    { id: 'kpis', size: 12 },
    { id: 'revenue', size: 8 },
    { id: 'forecast', size: 4 },
    { id: 'attention', size: 8 },
    { id: 'priorities', size: 4 },
    { id: 'pipeline', size: 6 },
    { id: 'funnel', size: 6 },
    { id: 'sources', size: 8 },
    { id: 'insights', size: 4 },
  ],
  team: [
    { id: 'kpis', size: 12 },
    { id: 'team', size: 12 },
    { id: 'revenue', size: 8 },
    { id: 'insights', size: 4 },
    { id: 'attention', size: 12 },
    { id: 'pipeline', size: 8 },
    { id: 'forecast', size: 4 },
  ],
  mine: [
    { id: 'kpis', size: 12 },
    { id: 'attention', size: 8 },
    { id: 'priorities', size: 4 },
    { id: 'revenue', size: 8 },
    { id: 'pipeline', size: 4 },
    { id: 'activity', size: 12 },
  ],
  workspace: [
    { id: 'people', size: 4 },
    { id: 'setup', size: 8 },
    { id: 'activity', size: 12 },
  ],
};
const defaultKpis: Record<DashboardView, DashboardKpi[]> = {
  overview: [
    'won',
    'winRate',
    'openPipeline',
    'weightedPipeline',
    'newLeads',
    'leadConversion',
  ],
  team: [
    'won',
    'winRate',
    'averageDeal',
    'salesCycle',
    'openPipeline',
    'overdueTasks',
  ],
  mine: [
    'won',
    'winRate',
    'openPipeline',
    'newLeads',
    'tasksCompleted',
    'overdueTasks',
  ],
  workspace: ['won', 'openPipeline', 'newLeads'],
};

export const holds = (held: PermissionKey[], needed: PermissionKey[]) =>
  needed.every((grant) => held.includes(grant));

export function canUseWidget(id: DashboardWidget, held: PermissionKey[]) {
  const { grants, any } = widgets[id];
  return (
    holds(held, grants) && (!any || any.some((grant) => held.includes(grant)))
  );
}

const kpiGrants: Record<DashboardKpi, PermissionKey[]> = {
  won: sales,
  winRate: sales,
  openPipeline: sales,
  weightedPipeline: sales,
  averageDeal: sales,
  salesCycle: sales,
  lostDeals: sales,
  newLeads: ['leads.read'],
  leadConversion: ['leads.read'],
  tasksCompleted: ['activities.read'],
  overdueTasks: ['activities.read'],
};
export const canUseKpi = (id: DashboardKpi, held: PermissionKey[]) =>
  holds(held, kpiGrants[id]);

/** A saved layout or the default, without widgets this role cannot read. */
export function layoutFor(
  view: DashboardView,
  settings: DashboardSettings | null,
  held: PermissionKey[],
): LayoutItem[] {
  return (settings?.layouts[view] ?? defaultLayouts[view]).filter(({ id }) =>
    canUseWidget(id, held),
  );
}
export const kpisFor = (
  view: DashboardView,
  settings: DashboardSettings | null,
  held: PermissionKey[],
) =>
  (settings?.kpis[view] ?? defaultKpis[view]).filter((id) =>
    canUseKpi(id, held),
  );

export const availableViews = (held: PermissionKey[]) =>
  (Object.keys(views) as DashboardView[]).filter((view) =>
    holds(held, views[view].grants),
  );

const roleViews: Partial<Record<RoleKey, DashboardView>> = {
  MANAGER: 'team',
  MEMBER: 'mine',
};
/** The address, then the member's own choice, then the usual one for a role. */
export function currentView(
  requested: DashboardView | undefined,
  saved: DashboardView | null | undefined,
  role: RoleKey,
  held: PermissionKey[],
): DashboardView {
  const available = availableViews(held);
  return (
    [requested, saved, roleViews[role]].find(
      (view) => view && available.includes(view),
    ) ?? 'overview'
  );
}
