import { Outlet, useLocation } from '@tanstack/react-router';
import { AppShell } from './app-shell';
import { RouteEffects } from '../components/route-effects';
import { ThemeMenu } from '../components/theme-menu';
import { AccountMenu } from '../components/account-menu';

const accountPaths = [
  '/sign-in',
  '/sign-up',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
  '/onboarding',
  '/workspaces/new',
  '/accept-invitation',
];
export function RootLayout() {
  const path = useLocation({ select: (location) => location.pathname });
  if (!accountPaths.includes(path)) return <AppShell />;
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="auth-appearance">
        <ThemeMenu />
        {['/onboarding', '/workspaces/new', '/accept-invitation'].includes(
          path,
        ) && <AccountMenu />}
      </div>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <RouteEffects />
    </>
  );
}
