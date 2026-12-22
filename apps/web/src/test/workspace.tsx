import type { ReactNode } from 'react';
import { act, render } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { vi } from 'vitest';
import type {
  ActivityView,
  AuthSession,
  OrganizationDirectory,
  PermissionKey,
  DealView,
  Today,
  WorkspaceAccess,
  WorkspaceHome,
} from '@crm/contracts';
import { TooltipProvider } from '@crm/ui';
import { queryClient } from '../app/query-client';
import { dashboardFixtures } from './dashboard-fixtures';
import { leadView } from './lead-fixtures';

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
export const userId = id(1);
export const organizationId = id(2);
const role = { id: id(4), key: 'OWNER', name: 'Owner' } as const;
const at = '2026-12-01T00:00:00.000Z';
const permissions: PermissionKey[] = [
  'organization.read',
  'contacts.create',
  'contacts.read',
  'companies.read',
  'deals.read',
  'deals.update',
  'pipelines.read',
  'sales.read',
  'activities.read',
];
export const access: WorkspaceAccess = {
  organizationId,
  membershipId: id(3),
  role,
  permissions,
  assignableRoles: [],
};
export const context = {
  userId,
  organizationId,
  organizationName: 'Acme',
  access,
};
const summary = {
  id: organizationId,
  name: 'Acme',
  slug: 'acme',
  membership: {
    id: id(3),
    joinedAt: at,
    role: { key: role.key, name: role.name },
  },
};
const session: AuthSession = {
  user: {
    id: userId,
    name: 'Alex Morgan',
    email: 'alex@example.test',
    emailVerified: true,
    createdAt: at,
  },
  session: { id: id(8), expiresAt: '2027-12-01T00:00:00.000Z' },
  csrfToken: `${'a'.repeat(64)}.${'b'.repeat(64)}`,
};
const directory: OrganizationDirectory = {
  organizations: [summary],
  activeOrganization: summary,
  total: 1,
  nextCursor: null,
};
const home: WorkspaceHome = {
  organizationId,
  memberCount: 1,
  teamCount: 0,
  pendingInvitationCount: null,
  people: [],
  checklist: [
    {
      key: 'preferences',
      title: 'Review your preferences',
      description: 'Choose how dates and times appear.',
      status: 'pending',
      optional: true,
      action: 'preferences',
    },
  ],
  activityAvailable: false,
  activity: [],
};
const deal: DealView = {
  id: id(5),
  name: 'Renewal',
  amount: null,
  currency: 'USD',
  expectedCloseDate: '2027-01-01',
  closedAt: null,
  pipeline: { id: id(6), name: 'Sales' },
  stage: {
    id: id(7),
    name: 'Open',
    kind: 'OPEN',
    position: 0,
    probability: 10,
  },
  contact: null,
  company: null,
  owner: null,
  revision: 0,
  createdAt: at,
  updatedAt: at,
};
const today: Today = {
  date: '2026-12-14',
  tasks: { overdueCount: 0, todayCount: 0, items: [] },
  meetings: null,
  deals: {
    total: 1,
    currency: 'USD',
    items: [{ signal: 'MISSING_AMOUNT', deal }],
  },
};
export const dashboard = dashboardFixtures(deal);
export const note: ActivityView = {
  id: id(9),
  kind: 'NOTE',
  title: 'Call notes',
  body: '',
  dueDate: null,
  completedAt: null,
  status: null,
  priority: null,
  assignee: null,
  record: { kind: 'contact', id: id(9), name: 'Dana Wells' },
  file: null,
  author: null,
  source: 'MEMBER',
  occurredAt: at,
  outcome: null,
  direction: null,
  durationMinutes: null,
  pinned: false,
  revision: 0,
  createdAt: at,
  updatedAt: at,
};
const root = `/api/v1/organizations/${organizationId}`;

/** Every endpoint the shell and Home read, answered as the API would. */
export const endpoints = {
  session: '/api/v1/auth/session',
  directory: '/api/v1/organizations?q=&limit=20',
  organization: root,
  access: `${root}/access`,
  home: `${root}/home`,
  today: `${root}/today`,
  activities: `${root}/activities?q=&limit=20`,
  /** The Activity feed and record timelines, with any filters. */
  feed: `${root}/activities`,
  counts: `${root}/activities/counts`,
  entry: `${root}/activities/${id(9)}`,
  summaryAccess: `${root}/activities/conversation-summary/access`,
  options: `${root}/dashboard/options`,
  preferences: `${root}/dashboard/preferences`,
  summary: `${root}/dashboard/summary`,
  pipeline: `${root}/dashboard/pipeline`,
  forecast: `${root}/dashboard/forecast`,
  attention: `${root}/dashboard/attention`,
  records: `${root}/dashboard/records`,
  leadSettings: `${root}/lead-settings`,
  /** Lead list and create. */
  leads: `${root}/leads`,
  leadMatches: `${root}/leads/matches`,
  leadStatus: `${root}/leads/status`,
  leadCounts: `${root}/leads/counts`,
  /** The fixture lead, read and edited on its own. */
  lead: `${root}/leads/${leadView().id}`,
  leadHistory: `${root}/leads/${leadView().id}/history`,
} as const;
type Endpoint = keyof typeof endpoints;
const bodies: Record<Endpoint, unknown> = {
  session,
  directory,
  organization: {
    ...summary,
    createdAt: at,
    timeZone: 'UTC',
    defaultLocale: 'en',
    memberCount: 1,
  },
  access,
  home,
  today,
  ...dashboard,
  activities: { total: 1, nextCursor: null, activities: [note] },
  feed: { total: 1, nextCursor: null, activities: [note] },
  counts: {
    counts: { ALL: 1, NOTE: 1, TASK: 0, TAG: 0, FILE: 0, CALL: 0, MEETING: 0 },
  },
  entry: { activity: note },
  summaryAccess: { available: false },
  leads: {
    total: 0,
    nextCursor: null,
    leads: [],
    today: '2026-12-14',
    responseTargetMinutes: 60,
  },
  leadMatches: { leads: [], contacts: [] },
  leadStatus: { updated: 1 },
  leadCounts: {
    views: { mine: 0, unassigned: 0, open: 0, closed: 0 },
    queues: {
      first_touch: 0,
      over_target: 0,
      no_next_step: 0,
      follow_up_due: 0,
    },
    statuses: { NEW: 0, ATTEMPTING: 0, CONNECTED: 0, QUALIFIED: 0 },
  },
  lead: { lead: leadView() },
  leadHistory: { changes: [] },
  leadSettings: {
    revision: 0,
    responseTargetMinutes: 60,
    sources: [],
    reasons: [],
  },
};

type Answer = (method: string, url: string) => Response | Promise<Response>;
const overrides = new Map<Endpoint, Answer>();
/** Every request since the workspace started, newest last. */
export const requests: { url: string; method: string; body: unknown }[] = [];

/** Answers one endpoint with another body until `restore` is called. */
export function answer(endpoint: Endpoint, body: unknown) {
  overrides.set(endpoint, () => Response.json(body));
}

/** Answers one endpoint by method until `restore` is called. */
export function respond(endpoint: Endpoint, reply: Answer) {
  overrides.set(endpoint, reply);
}

/** Makes one endpoint fail with a status until `restore` is called. */
export function fail(endpoint: Endpoint, status: number, only?: 'PUT') {
  overrides.set(endpoint, (method) =>
    only && only !== method
      ? Response.json(bodies[endpoint])
      : new Response('{}', { status }),
  );
}
/** Holds one endpoint open until the returned function runs. */
export function hold(endpoint: Endpoint) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  overrides.set(endpoint, async () => {
    await gate;
    return Response.json(bodies[endpoint]);
  });
  return release;
}
export function restore(endpoint: Endpoint) {
  overrides.delete(endpoint);
}

/** Signs in to a workspace whose API answers normally unless told otherwise. */
export function startWorkspace() {
  overrides.clear();
  requests.length = 0;
  queryClient.clear();
  // jsdom lacks these layout APIs.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  Element.prototype.scrollIntoView = () => {};
  window.scrollTo = () => {};
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    requests.push({
      url,
      method,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    const names = Object.keys(endpoints) as Endpoint[];
    const endpoint =
      names.find((key) => endpoints[key] === url) ??
      names.find((key) => endpoints[key] === url.split('?')[0]);
    if (!endpoint) return new Response('{}', { status: 503 });
    return (
      overrides.get(endpoint)?.(method, url) ?? Response.json(bodies[endpoint])
    );
  });
}

/** Runs the background refresh that focus and polling trigger, and renders it. */
export const poll = () =>
  act(async () => {
    await queryClient.refetchQueries();
    // Queries notify the page in a later task.
    await new Promise((resolve) => setTimeout(resolve));
  });

export function renderAt(
  shell: () => ReactNode,
  page: () => ReactNode,
  path = '/workspace',
) {
  const rootRoute = createRootRoute({ component: shell });
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      createRoute({
        getParentRoute: () => rootRoute,
        path: '/workspace',
        component: page,
      }),
    ]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <RouterProvider router={router as never} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  return router;
}
