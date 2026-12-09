import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Skeleton,
} from '@crm/ui';
import { restoreCommandFocus, useShellStore } from '../stores/shell-store';

export function CommandLoading() {
  return (
    <Dialog
      open
      onOpenChange={(open) => useShellStore.getState().setCommandOpen(open)}
    >
      <DialogContent onCloseAutoFocus={restoreCommandFocus}>
        <DialogTitle className="ui-dialog-title">Command menu</DialogTitle>
        <DialogDescription className="ui-dialog-description">
          Find an available page or appearance action.
        </DialogDescription>
        <div role="status" aria-label="Loading commands">
          <Skeleton className="command-loading-line" />
          <Skeleton className="command-loading-line" />
          <span className="sr-only">Loading commands…</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
