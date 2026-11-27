import type { ActiveSession } from '@crm/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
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
import { clearAuthSession, revokeSession } from '../auth/api';

export function RevokeSessionDialog({
  session,
  onClose,
}: {
  session: ActiveSession | null;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const action = useMutation({
    mutationFn: revokeSession,
    onSuccess: async () => {
      if (session?.current) {
        clearAuthSession();
        onClose();
        void navigate({ to: '/sign-in' });
      } else {
        await client.invalidateQueries({ queryKey: ['account', 'sessions'] });
        onClose();
        toast.success('Session ended');
      }
    },
  });
  return (
    <Dialog
      open={Boolean(session)}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
          action.reset();
        }
      }}
    >
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          document.querySelector<HTMLElement>('#main h1')?.focus();
        }}
      >
        <DialogTitle className="ui-dialog-title">End this session?</DialogTitle>
        <DialogDescription className="ui-dialog-description">
          {session?.current
            ? 'You will be signed out of this browser and will need to sign in again.'
            : 'This browser will lose account access immediately and will need to sign in again.'}
        </DialogDescription>
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button
            disabled={action.isPending || !session}
            onClick={() => {
              if (session) action.mutate(session.id);
            }}
          >
            {action.isPending ? 'Ending session…' : 'End session'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
