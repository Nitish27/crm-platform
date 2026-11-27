import { useMutation } from '@tanstack/react-query';
import type { InvitationView } from '@crm/contracts';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@crm/ui';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from './collaboration-access';
import { resendInvitation, revokeInvitation } from './api';
import { collaborationSuccess } from './queries';
import { focusPageHeading } from './dialog-focus';

export function InvitationActions({
  context,
  invitation,
  operation,
  close,
}: {
  context: CollaborationContext;
  invitation: InvitationView;
  operation: 'resend' | 'revoke';
  close: () => void;
}) {
  const resend = operation === 'resend';
  const action = useMutation({
    mutationFn: () =>
      resend
        ? resendInvitation(context, invitation.id)
        : revokeInvitation(context, invitation.id),
    onSuccess: collaborationSuccess(
      context.userId,
      resend ? 'Replacement invitation queued' : 'Invitation revoked',
      close,
    ),
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent onCloseAutoFocus={focusPageHeading}>
        <DialogTitle className="ui-dialog-title">
          {resend ? 'Resend this invitation?' : 'Revoke this invitation?'}
        </DialogTitle>
        <DialogDescription className="ui-dialog-description">
          {resend
            ? `Send a new seven-day link to ${invitation.email}. The previous link will stop working.`
            : `The invitation for ${invitation.email} will stop working. They will need a new invitation to join.`}
        </DialogDescription>
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button disabled={action.isPending} onClick={() => action.mutate()}>
            {action.isPending
              ? 'Updating…'
              : resend
                ? 'Resend invitation'
                : 'Revoke invitation'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
