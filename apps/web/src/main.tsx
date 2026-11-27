import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { TooltipProvider } from '@crm/ui';
import { router } from './app/router';
import { ThemeProvider } from './features/appearance/theme-provider';
import { ToastViewport } from './app/components/toast-viewport';
import { queryClient } from './app/query-client';
import { AuthSynchronization } from './features/auth/auth-synchronization';
import { OrganizationSynchronization } from './features/organizations/organization-synchronization';
import { SettingsSynchronization } from './features/settings/settings-synchronization';
import '@fontsource-variable/geist';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('The application root is missing.');

createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <TooltipProvider delayDuration={250}>
        <QueryClientProvider client={queryClient}>
          <AuthSynchronization />
          <OrganizationSynchronization />
          <SettingsSynchronization />
          <RouterProvider router={router} />
          <ToastViewport />
        </QueryClientProvider>
      </TooltipProvider>
    </ThemeProvider>
  </StrictMode>,
);
