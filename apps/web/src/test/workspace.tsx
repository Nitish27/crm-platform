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
  SalesReport,
  Today,
  WorkspaceAccess,
  WorkspaceHome,
} from '@crm/contracts';
import { TooltipProvider } from '@crm/ui';
import { queryClient } from '../app/query-client';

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
const today: Today = {
  date: '2026-12-14',
  tasks: null,
  meetings: null,
  deals: {
    total: 1,
    currency: 'USD',
    items: [
      {
        signal: 'MISSING_AMOUNT',
        deal: {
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
        },
      },
    ],
  },
};
const sales: SalesReport = {
  month: '2026-12',
  currency: 'USD',
  wonAmount: '900.00',
  wonCount: 1,
  lostCount: 0,
  wonWithoutAmount: 0,
  winRate: 100,
  openAmount: '0.00',
  forecastAmount: '0.00',
  openCount: 0,
  openWithoutAmount: 0,
  undatedOpenCount: 0,
  undatedClosedCount: 0,
  target: null,
  stages: [],
};
const note: ActivityView = {
  id: id(9),
  kind: 'NOTE',
  title: 'Call notes',
  body: '',
  dueDate: null,
  completedAt: null,
  assignee: null,
  record: { kind: 'contact', id: id(9), name: 'Dana Wells' },
  file: null,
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
  sales: `${root}/sales/report?month=2026-12&currency=USD`,
  activities: `${root}/activities?q=&limit=20`,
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
  sales,
  activities: { total: 1, nextCursor: null, activities: [note] },
};

type Answer = () => Response | Promise<Response>;
const overrides = new Map<Endpoint, Answer>();

/** Makes one endpoint fail with a status until `restore` is called. */
export function fail(endpoint: Endpoint, status: number) {
  overrides.set(endpoint, () => new Response('{}', { status }));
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
  vi.stubGlobal('fetch', async (url: string) => {
    const endpoint = (Object.keys(endpoints) as Endpoint[]).find(
      (key) => endpoints[key] === url,
    );
    if (!endpoint) return new Response('{}', { status: 503 });
    return overrides.get(endpoint)?.() ?? Response.json(bodies[endpoint]);
  });
}

/** Runs the background refresh that focus and polling trigger, and renders it. */
export const poll = () =>
  act(async () => {
    await queryClient.refetchQueries();
    // Queries notify the page in a later task.
    await new Promise((resolve) => setTimeout(resolve));
  });

export function renderAt(shell: () => ReactNode, page: () => ReactNode) {
  const rootRoute = createRootRoute({ component: shell });
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      createRoute({
        getParentRoute: () => rootRoute,
        path: '/workspace',
        component: page,
      }),
    ]),
    history: createMemoryHistory({ initialEntries: ['/workspace'] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <RouterProvider router={router as never} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}
