import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
} from '@tanstack/react-router';
import { z } from 'zod';
import {
  crmOwnerFilterSchema,
  leadStatusSchema,
  type CrmOwnerFilter,
  type LeadStatus,
} from '@crm/contracts';
import { OverviewPage } from './components/overview-page';
import { RootLayout } from './layouts/root-layout';
import { queryClient } from './query-client';
import { authSessionOptions } from '../features/auth/api';
import { parseSearch } from '../features/dashboard/dashboard-filters';
import { parseActivitySearch } from '../features/activities/activity-search';
import { parseTaskSearch } from '../features/tasks/task-search';
import { PageSkeleton } from './components/page-skeleton';
import { RouteError } from './components/route-error';

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: () => (
    <div className="not-found">
      <h1 tabIndex={-1}>Page not found</h1>
      <p>This destination is not available.</p>
      <a href="/">Return to overview</a>
    </div>
  ),
});
const overviewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: OverviewPage,
});
async function requireAccount() {
  const session = await queryClient.fetchQuery({
    ...authSessionOptions,
    staleTime: 0,
  });
  if (!session.user) throw redirect({ to: '/sign-in' });
}
export const router = createRouter({
  routeTree: rootRoute.addChildren([
    overviewRoute,
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/platform',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/platform/platform-page'),
        'PlatformPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/platform/workspaces/$organizationId',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/platform/platform-workspace'),
        'PlatformWorkspacePage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/reports',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/reports/reports-page'),
        'ReportsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/integrations',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/integrations/integrations-page'),
        'IntegrationsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/assistant',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/assistant/assistant-page'),
        'AssistantPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/directory',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/directory/directory-page'),
        'DirectoryPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/activities',
      validateSearch: parseActivitySearch,
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/activities/activities-page'),
        'ActivitiesPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/tasks',
      validateSearch: parseTaskSearch,
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/tasks/tasks-page'),
        'TasksPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/workflows',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/workflows/workflows-page'),
        'WorkflowsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/workflows/new',
      validateSearch: (value: Record<string, unknown>) =>
        value.mode === 'ai' ? { mode: 'ai' as const } : {},
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/workflows/workflows-page'),
        'NewWorkflowPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/workflows/$workflowId',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/workflows/workflows-page'),
        'WorkflowDetailsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/sales',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/sales/sales-page'),
        'SalesPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/deals',
      validateSearch: (
        search: Record<string, unknown>,
      ): { pipelineId?: string } => {
        const pipelineId = z.uuid().safeParse(search.pipelineId);
        return pipelineId.success ? { pipelineId: pipelineId.data } : {};
      },
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/crm/deals-page'),
        'DealsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/deals/$dealId',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/crm/deal-details-page'),
        'DealDetailsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/pipelines',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/crm/pipelines-page'),
        'PipelinesPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/leads',
      validateSearch: (
        search: Record<string, unknown>,
      ): { owner?: CrmOwnerFilter; status?: LeadStatus } => {
        const owner = crmOwnerFilterSchema.safeParse(search.owner);
        const status = leadStatusSchema.safeParse(search.status);
        return {
          ...(owner.success ? { owner: owner.data } : {}),
          ...(status.success ? { status: status.data } : {}),
        };
      },
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/crm/leads-page'),
        'LeadsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/leads/$leadId',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/crm/lead-details-page'),
        'LeadDetailsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/contacts',
      validateSearch: (
        search: Record<string, unknown>,
      ): { companyId?: string } => {
        const companyId = z.uuid().safeParse(search.companyId);
        return companyId.success ? { companyId: companyId.data } : {};
      },
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/crm/crm-directory'),
        'ContactsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/contacts/$contactId',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/crm/crm-details'),
        'ContactDetailsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/companies',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/crm/crm-directory'),
        'CompaniesPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/companies/$companyId',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/crm/crm-details'),
        'CompanyDetailsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/settings/audit',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/audit/audit-page'),
        'WorkspaceAuditPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/settings/activity',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/audit/audit-page'),
        'AccountActivityPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/settings/profile',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/settings/profile-page'),
        'ProfilePage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/settings/preferences',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/settings/preferences-page'),
        'PreferencesPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/settings/mcp',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/mcp/mcp-settings-page'),
        'McpSettingsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/settings/billing',
      validateSearch: (value: Record<string, unknown>) =>
        value.checkout === 'returned' ? { checkout: 'returned' as const } : {},
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/billing/billing-page'),
        'BillingPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/settings/workspace',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/settings/workspace-settings-page'),
        'WorkspaceSettingsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/teams',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/collaboration/teams-page'),
        'TeamsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/teams/$teamId',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/collaboration/team-details-page'),
        'TeamDetailsPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/roles',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/collaboration/roles-page'),
        'RolesPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/members',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/collaboration/members-page'),
        'MembersPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/accept-invitation',
      component: lazyRouteComponent(
        () => import('../features/invitations/accept-invitation-page'),
        'AcceptInvitationPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/workspace',
      validateSearch: parseSearch,
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/dashboard/dashboard-page'),
        'DashboardPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/workspaces',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/organizations/workspaces-page'),
        'WorkspacesPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/workspaces/new',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/organizations/onboarding-page'),
        'OnboardingPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/onboarding',
      beforeLoad: requireAccount,
      component: lazyRouteComponent(
        () => import('../features/organizations/onboarding-page'),
        'OnboardingPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/sign-in',
      component: lazyRouteComponent(
        () => import('../features/auth/sign-in-page'),
        'SignInPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/sign-up',
      component: lazyRouteComponent(
        () => import('../features/auth/sign-up-page'),
        'SignUpPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/verify-email',
      component: lazyRouteComponent(
        () => import('../features/auth/verify-email-page'),
        'VerifyEmailPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/forgot-password',
      component: lazyRouteComponent(
        () => import('../features/auth/forgot-password-page'),
        'ForgotPasswordPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/reset-password',
      component: lazyRouteComponent(
        () => import('../features/auth/reset-password-page'),
        'ResetPasswordPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/settings/security',
      beforeLoad: async () => {
        const session = await queryClient.fetchQuery({
          ...authSessionOptions,
          staleTime: 0,
        });
        if (!session.user) throw redirect({ to: '/sign-in' });
      },
      component: lazyRouteComponent(
        () => import('../features/security/security-page'),
        'SecurityPage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/settings/appearance',
      component: lazyRouteComponent(
        () => import('../features/appearance/appearance-page'),
        'AppearancePage',
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/design-system',
      component: lazyRouteComponent(
        () => import('../features/design-system/design-system-page'),
        'DesignSystemPage',
      ),
    }),
  ]),
  defaultPreload: 'intent',
  defaultPendingComponent: PageSkeleton,
  defaultErrorComponent: RouteError,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
