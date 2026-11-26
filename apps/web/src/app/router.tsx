import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
} from '@tanstack/react-router';
import { FoundationPage } from '../features/foundation/foundation-page';
import { AppShell } from './layouts/app-shell';
import { PageSkeleton } from './components/page-skeleton';
import { RouteError } from './components/route-error';

const rootRoute = createRootRoute({
  component: AppShell,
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
  component: FoundationPage,
});
export const router = createRouter({
  routeTree: rootRoute.addChildren([
    overviewRoute,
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
