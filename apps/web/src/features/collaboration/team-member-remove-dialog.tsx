import { useMutation } from '@tanstack/react-query';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@crm/ui';
import type { CollaborationContext } from './collaboration-access';
import { assignTeamMember } from './api';
import { collaborationSuccess } from './queries';
import { focusPageHeading } from './dialog-focus';
import { AuthFeedback } from '../auth/auth-feedback';

export function TeamMemberRemoveDialog({
  context,
  teamId,
  member,
  close,
}: {
  context: CollaborationContext;
  teamId: string;
  member: { membershipId: string; email: string };
  close: () => void;
}) {
  const action = useMutation({
    mutationFn: () =>
      assignTeamMember(context, teamId, member.membershipId, false),
    onSuccess: collaborationSuccess(
      context.userId,
      'Team member removed',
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
          Remove from this team?
        </DialogTitle>
        <DialogDescription className="ui-dialog-description">
          Remove {member.email} from this team. Their workspace access and role
          will stay the same.
        </DialogDescription>
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button disabled={action.isPending} onClick={() => action.mutate()}>
            {action.isPending ? 'Removing…' : 'Remove from team'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
