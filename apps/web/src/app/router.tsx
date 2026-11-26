import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from '@tanstack/react-router';
import { FoundationPage } from '../features/foundation/foundation-page';
import { AppearancePage } from '../features/appearance/appearance-page';

const rootRoute = createRootRoute({
  component: () => <Outlet />,
  notFoundComponent: () => (
    <main className="not-found">
      <h1>Page not found</h1>
      <p>This destination is not available.</p>
      <a href="/">Return to overview</a>
    </main>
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
      component: AppearancePage,
    }),
  ]),
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
