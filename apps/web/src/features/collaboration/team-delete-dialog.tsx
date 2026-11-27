import { useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { TeamView } from '@crm/contracts';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  toast,
} from '@crm/ui';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from './collaboration-access';
import { deleteTeam } from './api';
import { refreshCollaboration } from './queries';
import { focusPageHeading } from './dialog-focus';

export function TeamDeleteDialog({
  context,
  team,
  close,
}: {
  context: CollaborationContext;
  team: TeamView;
  close: () => void;
}) {
  const navigate = useNavigate();
  const action = useMutation({
    mutationFn: () => deleteTeam(context, team.id),
    onSuccess: async () => {
      close();
      toast.success('Team deleted');
      await refreshCollaboration(context.userId);
      await navigate({ to: '/teams', replace: true });
    },
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent onCloseAutoFocus={focusPageHeading}>
        <DialogTitle className="ui-dialog-title">Delete this team?</DialogTitle>
        <DialogDescription className="ui-dialog-description">
          Delete {team.name} and its team assignments. People will keep their
          workspace memberships and roles. This action cannot be undone.
        </DialogDescription>
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button disabled={action.isPending} onClick={() => action.mutate()}>
            {action.isPending ? 'Deleting…' : 'Delete team'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
