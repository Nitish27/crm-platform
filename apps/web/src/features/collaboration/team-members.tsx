import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, StatusMessage } from '@crm/ui';
import type { CollaborationContext } from './collaboration-access';
import { teamMembersOptions } from './queries';
import {
  DirectoryError,
  DirectoryPaging,
  DirectorySearch,
} from './directory-controls';
import { useDirectoryState } from './directory-state';
import { TeamMemberRemoveDialog } from './team-member-remove-dialog';
import { PageSkeleton } from '../../app/components/page-skeleton';

export function TeamMembers({
  context,
  teamId,
}: {
  context: CollaborationContext;
  teamId: string;
}) {
  const state = useDirectoryState();
  const members = useQuery(
    teamMembersOptions(context, teamId, state.search, state.cursor),
  );
  const [selected, setSelected] = useState<{
    membershipId: string;
    email: string;
  } | null>(null);
  return (
    <section
      className="collaboration-section"
      aria-labelledby="team-members-heading"
    >
      <div className="collaboration-section-heading">
        <div>
          <h2 id="team-members-heading">Team members</h2>
          <p>Workspace members assigned to this team.</p>
        </div>
        <span className="collaboration-count">
          {members.data?.total ?? '—'} members
        </span>
      </div>
      <DirectorySearch
        id="team-people-search"
        label="Search team members"
        state={state}
      />
      {members.isPending ? (
        <PageSkeleton />
      ) : members.isError ? (
        <DirectoryError
          error={members.error}
          retry={() => {
            state.first();
            void members.refetch();
          }}
        />
      ) : (
        <>
          {!members.data.members.length ? (
            <StatusMessage title="This team has no matching members.">
              Add existing workspace members or try another search.
            </StatusMessage>
          ) : (
            <div
              className="collaboration-table-scroll"
              tabIndex={0}
              role="region"
              aria-label="Team members table"
            >
              <table className="collaboration-table">
                <caption className="sr-only">
                  Team members and workspace roles
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Member</th>
                    <th scope="col">Workspace role</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {members.data.members.map((member) => (
                    <tr key={member.membershipId}>
                      <td>
                        <strong>{member.name}</strong>
                        <span>{member.email}</span>
                      </td>
                      <td>
                        <span className="workspace-role">{member.role}</span>
                      </td>
                      <td>
                        {context.access.permissions.includes('teams.update') ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelected(member)}
                          >
                            Remove from team
                          </Button>
                        ) : (
                          <span className="collaboration-muted">Read only</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <DirectoryPaging
            state={state}
            nextCursor={members.data.nextCursor}
            label="Team members"
          />
        </>
      )}
      {selected && (
        <TeamMemberRemoveDialog
          context={context}
          teamId={teamId}
          member={selected}
          close={() => setSelected(null)}
        />
      )}
    </section>
  );
}
