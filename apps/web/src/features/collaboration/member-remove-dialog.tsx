import { useMutation } from '@tanstack/react-query';
import type { MemberView } from '@crm/contracts';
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
import { removeMember } from './api';
import { collaborationSuccess } from './queries';
import { focusPageHeading } from './dialog-focus';

export function MemberRemoveDialog({
  context,
  member,
  close,
}: {
  context: CollaborationContext;
  member: MemberView;
  close: () => void;
}) {
  const action = useMutation({
    mutationFn: () => removeMember(context, member.id),
    onSuccess: collaborationSuccess(context.userId, 'Member removed', close),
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
          Remove this member?
        </DialogTitle>
        <DialogDescription className="ui-dialog-description">
          {member.user.email} will lose access to {context.organizationName} and
          its teams. Invitations they issued will be invalidated. Their account
          and other workspaces stay available.
        </DialogDescription>
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button
            onClick={() => action.mutate()}
            disabled={action.isPending || !member.canRemove}
          >
            {action.isPending ? 'Removing…' : 'Remove member'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
