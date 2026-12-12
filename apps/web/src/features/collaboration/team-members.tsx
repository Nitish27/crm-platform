import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Badge,
  Button,
  Person,
  StatusMessage,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@crm/ui';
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
            <TableContainer label="Team members table">
              <Table>
                <TableCaption>Team members and workspace roles</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    <TableHead>Workspace role</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.data.members.map((member) => (
                    <TableRow key={member.membershipId}>
                      <TableCell>
                        <Person name={member.name} detail={member.email} />
                      </TableCell>
                      <TableCell>
                        <Badge>{member.role}</Badge>
                      </TableCell>
                      <TableCell>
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
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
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
