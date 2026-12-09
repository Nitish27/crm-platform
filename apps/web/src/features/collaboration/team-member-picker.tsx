import { useMutation, useQuery } from '@tanstack/react-query';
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
import { collaborationSuccess, membersOptions } from './queries';
import {
  DirectoryError,
  DirectoryPaging,
  DirectorySearch,
} from './directory-controls';
import { useDirectoryState } from './directory-state';
import { focusPageHeading } from './dialog-focus';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { AuthFeedback } from '../auth/auth-feedback';

export function TeamMemberPicker({
  context,
  teamId,
  close,
}: {
  context: CollaborationContext;
  teamId: string;
  close: () => void;
}) {
  const state = useDirectoryState();
  const members = useQuery(membersOptions(context, state.search, state.cursor));
  const action = useMutation({
    mutationFn: (membershipId: string) =>
      assignTeamMember(context, teamId, membershipId, true),
    onSuccess: collaborationSuccess(
      context.userId,
      'Team membership confirmed',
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
      <DialogContent
        className="team-member-picker-dialog"
        onCloseAutoFocus={focusPageHeading}
      >
        <DialogTitle className="ui-dialog-title">Add team members</DialogTitle>
        <DialogDescription className="ui-dialog-description">
          Choose an existing member of this workspace. Their workspace role
          stays the same.
        </DialogDescription>
        <DirectorySearch
          id="team-member-search"
          label="Search workspace members"
          state={state}
        />
        <AuthFeedback error={action.error} />
        <div
          className="team-picker-results"
          role="region"
          aria-label="Workspace member choices"
          tabIndex={0}
        >
          {members.isPending ? (
            <PageSkeleton />
          ) : members.isError ? (
            <DirectoryError
              error={members.error}
              retry={() => void members.refetch()}
            />
          ) : (
            <>
              <ul
                className="collaboration-member-picker"
                aria-label="Available workspace members"
              >
                {members.data.members.map((member) => {
                  const existing = member.teams.some(
                    (team) => team.id === teamId,
                  );
                  return (
                    <li key={member.id}>
                      <div>
                        <strong>{member.user.name}</strong>
                        <span>{member.user.email}</span>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={existing || action.isPending}
                        aria-label={
                          existing
                            ? `${member.user.email} already added`
                            : `Add ${member.user.email}`
                        }
                        onClick={() => action.mutate(member.id)}
                      >
                        {existing ? 'Already added' : 'Add'}
                      </Button>
                    </li>
                  );
                })}
              </ul>
              {!members.data.members.length && (
                <p className="collaboration-muted">
                  No members match this search.
                </p>
              )}
              <DirectoryPaging
                state={state}
                nextCursor={members.data.nextCursor}
                label="Available members"
              />
            </>
          )}
        </div>
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary">Done</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
