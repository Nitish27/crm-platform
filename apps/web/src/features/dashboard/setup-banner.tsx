import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@crm/ui';
import type { ChecklistItem } from '@crm/contracts';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { setupDestinations } from '../organizations/setup-destinations';
import { WorkspaceChecklist } from '../organizations/workspace-checklist';

const steps = {
  preferences: 'review your preferences',
  members: 'invite a colleague',
  teams: 'create a team',
  'workspace-settings': 'review workspace settings',
} as const;

/** A single line for the next setup step. It leaves when nothing is pending. */
export function SetupBanner({
  context,
  items,
}: {
  context: CollaborationContext;
  items: ChecklistItem[];
}) {
  const [open, setOpen] = useState(false);
  const next = items.find((item) => item.status === 'pending' && item.action);
  const done = items.filter((item) => item.status === 'complete').length;
  if (!next?.action && !open) return null;
  return (
    <>
      {next?.action && (
        <section className="dash-setup" aria-label="Workspace setup">
          <p>
            <strong>Next setup step: {steps[next.action]}.</strong> {done} of{' '}
            {items.length} done.
          </p>
          <div>
            <Button asChild size="sm" variant="ghost">
              <Link to={setupDestinations[next.action]}>Start</Link>
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
              All steps
            </Button>
          </div>
        </section>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle className="ui-dialog-title">Workspace setup</DialogTitle>
          <DialogDescription className="ui-dialog-description">
            {done} of {items.length} steps complete. Skip any step you do not
            need.
          </DialogDescription>
          <WorkspaceChecklist scope={context} items={items} />
        </DialogContent>
      </Dialog>
    </>
  );
}
