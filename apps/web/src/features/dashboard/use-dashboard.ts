import { createContext, useContext } from 'react';
import type {
  DashboardFilters,
  DashboardKpi,
  DashboardQuery,
  DashboardView,
  DashboardWidget,
  SalesSignal,
} from '@crm/contracts';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import type { useRegionalFormat } from '../settings/use-regional-format';
import type { InsightRecords } from './insights';

/** A number on the page whose records the member asked to see. */
export type RecordsRequest = InsightRecords & {
  from?: string;
  to?: string;
  horizon?: 'month' | 'quarter';
  owner?: string;
  description?: string;
};

export type DashboardState = {
  context: CollaborationContext;
  view: DashboardView;
  query: DashboardQuery;
  filters: DashboardFilters;
  kpis: DashboardKpi[];
  widgets: DashboardWidget[];
  /** Today in the workspace time zone. */
  today: string;
  /** The zone that decides which day a moment counts on. */
  timeZone: string;
  format: ReturnType<typeof useRegionalFormat>;
  openRecords: (request: RecordsRequest) => void;
  signal: SalesSignal | undefined;
  showSignal: (signal: SalesSignal | undefined) => void;
};

export const DashboardContext = createContext<DashboardState | null>(null);

export function useDashboard() {
  const state = useContext(DashboardContext);
  if (!state) throw new Error('Dashboard widgets need the dashboard page');
  return state;
}
