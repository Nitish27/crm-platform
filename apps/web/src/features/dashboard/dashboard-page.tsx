import { useState, type ComponentType } from 'react';
import {
  useIsFetching,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import { Link, Navigate, useNavigate, useSearch } from '@tanstack/react-router';
import { RefreshCw, SlidersHorizontal } from 'lucide-react';
import { Button, EmptyState, Skeleton, StatusMessage, Tooltip } from '@crm/ui';
import type {
  DashboardPreference,
  DashboardWidget,
  SalesSignal,
} from '@crm/contracts';
import { currentData } from '../../app/current-data';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { crmReadKey, refreshCrm } from '../crm/queries';
import { organizationOptions } from '../organizations/queries';
import { WorkspaceAccess } from '../organizations/workspace-access';
import { useRegionalFormat } from '../settings/use-regional-format';
import { AttentionWidget } from './attention-widget';
import { CustomizeSheet } from './customize-sheet';
import {
  optionsOptions,
  preferencesOptions,
  summaryOptions,
} from './dashboard-api';
import {
  filtersOf,
  parseSearch,
  resolveQuery,
  type DashboardSearch,
} from './dashboard-filters';
import { periodText } from './dashboard-format';
import {
  availableViews,
  currentView,
  kpisFor,
  layoutFor,
  views,
  widgets,
} from './dashboard-layout';
import { summarizeDay } from './day-summary';
import { ActiveFilters, FilterPicker } from './filter-picker';
import { ForecastWidget } from './forecast-widget';
import { InsightsWidget } from './insights-widget';
import { KpiStrip } from './kpi-strip';
import { FunnelWidget, SourcesWidget } from './leads-widgets';
import { PeriodPicker } from './period-picker';
import { PipelineWidget } from './pipeline-widget';
import { PrioritiesWidget } from './priorities-widget';
import { RecordsDrawer } from './records-drawer';
import { RevenueWidget } from './revenue-widget';
import { SetupBanner } from './setup-banner';
import { StartPanel } from './start-panel';
import { TeamWidget } from './team-widget';
import { todayOptions } from './today-api';
import {
  DashboardContext,
  type DashboardState,
  type RecordsRequest,
} from './use-dashboard';
import { WidgetBoundary } from './widget-boundary';
import { ActivityWidget, PeopleWidget, SetupWidget } from './workspace-widgets';
import { workspaceHomeOptions } from './workspace-home';
import './dashboard.css';

const components: Record<DashboardWidget, ComponentType> = {
  kpis: KpiStrip,
  revenue: RevenueWidget,
  forecast: ForecastWidget,
  insights: InsightsWidget,
  pipeline: PipelineWidget,
  funnel: FunnelWidget,
  sources: SourcesWidget,
  attention: AttentionWidget,
  priorities: PrioritiesWidget,
  team: TeamWidget,
  activity: ActivityWidget,
  people: PeopleWidget,
  setup: SetupWidget,
};

export function DashboardPage() {
  return (
    <WorkspaceAccess>
      {({ directory }) =>
        directory.activeOrganization ? (
          <CollaborationAccess permission="organization.read">
            {(context) => <Dashboard context={context} />}
          </CollaborationAccess>
        ) : (
          <Navigate
            to={directory.total ? '/workspaces' : '/onboarding'}
            replace
          />
        )
      }
    </WorkspaceAccess>
  );
}

function Dashboard({ context }: { context: CollaborationContext }) {
  const workspace = useQuery(
    organizationOptions(context.userId, context.organizationId),
  );
  const organization = currentData(workspace);
  const preference = useQuery(preferencesOptions(context));
  if (workspace.isError && !organization)
    return (
      <div className="dash-page">
        <header className="dash-header">
          <h1 tabIndex={-1}>Workspace unavailable</h1>
        </header>
        <StatusMessage
          tone="error"
          title="This workspace could not be opened"
          action={
            <Button asChild variant="secondary">
              <Link to="/workspaces">Choose a workspace</Link>
            </Button>
          }
        >
          {workspace.error.message}
        </StatusMessage>
      </div>
    );
  // The saved layout decides what loads, so nothing else starts before it.
  if (preference.isPending || workspace.isPending)
    return (
      <div className="dash-page">
        <header className="dash-header">
          <h1 tabIndex={-1}>Home</h1>
        </header>
        <div className="dash-grid" role="status" aria-label="Loading Home">
          <Skeleton data-size={12} style={{ height: 132 }} />
          <Skeleton data-size={8} style={{ height: 420 }} />
          <Skeleton data-size={4} style={{ height: 420 }} />
        </div>
      </div>
    );
  return (
    <DashboardContent
      context={context}
      organization={organization}
      preference={preference}
    />
  );
}

function DashboardContent({
  context,
  organization,
  preference,
}: {
  context: CollaborationContext;
  organization: { timeZone: string; defaultLocale: string } | undefined;
  preference: UseQueryResult<DashboardPreference>;
}) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const search = parseSearch(useSearch({ strict: false }));
  const format = useRegionalFormat(organization);
  const { role, permissions } = context.access;
  const saved = currentData(preference);
  const settings = saved?.settings ?? null;
  const view = currentView(search.view, settings?.view, role.key, permissions);
  const query = resolveQuery(search, settings, view);
  const filters = filtersOf(query);
  const layout = layoutFor(view, settings, permissions);
  const kpis = kpisFor(view, settings, permissions);
  const aboutSales = view !== 'workspace';
  const personal = view === 'mine';

  const options = useQuery(optionsOptions(context));
  const choices = currentData(options);
  const summary = useQuery({
    ...summaryOptions(context, query),
    enabled: aboutSales,
  });
  const day = currentData(
    useQuery({ ...todayOptions(context), enabled: personal }),
  );
  const home = currentData(
    useQuery({ ...workspaceHomeOptions(context), enabled: aboutSales }),
  );
  const refreshing = useIsFetching({ queryKey: crmReadKey(context) }) > 0;

  const [records, setRecords] = useState<RecordsRequest>();
  const [customizing, setCustomizing] = useState(false);
  const [signal, setSignal] = useState<SalesSignal>();
  // A dialog opened without a trigger has nowhere to return focus to.
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const remember = () =>
    setOpener(
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null,
    );

  const change = (next: Record<string, unknown>) =>
    void navigate({
      to: '/workspace',
      search: parseSearch({ ...search, ...next }),
      replace: true,
      resetScroll: false,
    });
  const changePeriod = (next: DashboardSearch) =>
    change(next.range ? { from: undefined, to: undefined, ...next } : next);

  const state: DashboardState = {
    context,
    view,
    query,
    filters,
    kpis,
    widgets: layout.map(({ id }) => id),
    today: choices?.today ?? new Date().toISOString().slice(0, 10),
    timeZone: choices?.timeZone ?? organization?.timeZone ?? 'UTC',
    format,
    openRecords: (request) => {
      remember();
      setRecords(request);
    },
    signal,
    showSignal: setSignal,
  };
  const tabs = availableViews(permissions);
  const isEmpty =
    aboutSales &&
    choices !== undefined &&
    !choices.hasDeals &&
    !choices.hasLeads &&
    (choices.hasDeals !== null || choices.hasLeads !== null);
  const shown = isEmpty
    ? layout.filter(({ id }) => id === 'priorities' || id === 'activity')
    : layout;
  const { period, comparison, currency } = currentData(summary) ?? {};
  return (
    <DashboardContext value={state}>
      <div className="dash-page">
        <header className="dash-header">
          <div className="dash-title">
            <h1 tabIndex={-1}>{views[view].title}</h1>
            {!aboutSales ? (
              <p>{context.organizationName}: people, setup and changes.</p>
            ) : period ? (
              <>
                {personal && day && <p>{summarizeDay(day, format.locale)}</p>}
                <p>
                  {periodText(period, format.locale)}
                  {comparison &&
                    `, compared with ${periodText(comparison, format.locale)}`}
                  {currency && `. In ${currency}`}.
                </p>
              </>
            ) : (
              summary.isPending && <Skeleton className="dash-title-loading" />
            )}
          </div>
          <div className="dash-toolbar">
            {aboutSales && (
              <>
                <PeriodPicker
                  query={query}
                  locale={format.locale}
                  onChange={changePeriod}
                />
                <FilterPicker
                  filters={filters}
                  options={choices}
                  personal={personal}
                  onChange={change}
                />
              </>
            )}
            <Tooltip
              label={
                summary.dataUpdatedAt
                  ? `Refresh. Updated ${format.time(new Date(summary.dataUpdatedAt).toISOString())}`
                  : 'Refresh'
              }
            >
              <Button
                variant="secondary"
                size="icon"
                aria-label="Refresh"
                aria-busy={refreshing}
                className="dash-refresh"
                onClick={() => void refreshCrm(client, context)}
              >
                <RefreshCw size={16} aria-hidden="true" />
              </Button>
            </Tooltip>
            <Button
              variant="secondary"
              disabled={!saved}
              onClick={() => {
                remember();
                setCustomizing(true);
              }}
            >
              <SlidersHorizontal size={16} aria-hidden="true" />
              <span className="dash-customize-label">Customize</span>
            </Button>
          </div>
        </header>
        {tabs.length > 1 && (
          <nav className="ui-tabs-list dash-views" aria-label="Home views">
            {tabs.map((tab) => (
              <Link
                key={tab}
                className="ui-tab"
                to="/workspace"
                search={parseSearch({ ...search, view: tab })}
                replace
                resetScroll={false}
                activeProps={{}}
                aria-current={tab === view ? 'page' : undefined}
                data-state={tab === view ? 'active' : 'inactive'}
              >
                {views[tab].tab}
              </Link>
            ))}
          </nav>
        )}
        {aboutSales && (
          <ActiveFilters
            filters={filters}
            options={choices}
            personal={personal}
            onChange={change}
          />
        )}
        {preference.isError && !saved && (
          <StatusMessage
            tone="warning"
            title="Your saved layout could not be loaded"
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void preference.refetch()}
              >
                Try again
              </Button>
            }
          >
            This is the usual layout for your role. {preference.error.message}
          </StatusMessage>
        )}
        {aboutSales && home && (
          <SetupBanner context={context} items={home.checklist} />
        )}
        <div className="dash-grid">
          {isEmpty && (
            <div data-size={12}>
              <StartPanel context={context} />
            </div>
          )}
          {shown.map(({ id, size }) => {
            const Content = components[id];
            return (
              <div key={id} data-size={size}>
                <WidgetBoundary title={widgets[id].title}>
                  <Content />
                </WidgetBoundary>
              </div>
            );
          })}
          {!shown.length && !isEmpty && (
            <div data-size={12}>
              <section className="dash-widget" aria-label="No widgets">
                <EmptyState
                  title="This view has no widgets"
                  action={
                    <Button
                      variant="secondary"
                      disabled={!saved}
                      onClick={() => {
                        remember();
                        setCustomizing(true);
                      }}
                    >
                      Customize
                    </Button>
                  }
                >
                  Add the numbers and lists you want to see here.
                </EmptyState>
              </section>
            </div>
          )}
        </div>
        {records && (
          <RecordsDrawer
            request={records}
            returnFocus={opener}
            close={() => setRecords(undefined)}
          />
        )}
        {customizing && saved && (
          <CustomizeSheet
            context={context}
            view={view}
            saved={saved}
            returnFocus={opener}
            close={() => setCustomizing(false)}
          />
        )}
      </div>
    </DashboardContext>
  );
}
