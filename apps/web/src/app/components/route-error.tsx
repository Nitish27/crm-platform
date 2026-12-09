import type { ErrorComponentProps } from '@tanstack/react-router';
import { Button, StatusMessage } from '@crm/ui';
import { useShellStore } from '../stores/shell-store';

export function RouteError({ reset }: Pick<ErrorComponentProps, 'reset'>) {
  return (
    <div className="route-error">
      <h1 tabIndex={-1}>Something went wrong</h1>
      <StatusMessage tone="error" title="This page could not be loaded">
        Try again, or reload the application if the problem continues.
      </StatusMessage>
      <div className="route-error-actions">
        <Button
          onClick={() => {
            useShellStore.getState().setCommandOpen(false);
            useShellStore.getState().setMobileOpen(false);
            reset();
          }}
        >
          Try again
        </Button>
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Reload application
        </Button>
        <Button variant="ghost" asChild>
          <a href="/">Return to overview</a>
        </Button>
      </div>
    </div>
  );
}
