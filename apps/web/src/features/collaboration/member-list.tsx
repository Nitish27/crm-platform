import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { MemberView } from '@crm/contracts';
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
import { PageSkeleton } from '../../app/components/page-skeleton';
import type { CollaborationContext } from './collaboration-access';
import { membersOptions } from './queries';
import {
  DirectoryError,
  DirectoryPaging,
  DirectorySearch,
} from './directory-controls';
import { MemberRoleDialog } from './member-role-dialog';
import { MemberRemoveDialog } from './member-remove-dialog';

export function MemberList({ context }: { context: CollaborationContext }) {
  const state = useDirectoryState();
  const rows = useQuery(membersOptions(context, state.search, state.cursor));
  const [selected, setSelected] = useState<{
    member: MemberView;
    action: 'role' | 'remove';
  } | null>(null);
  return (
    <section
      className="collaboration-section"
      aria-labelledby="member-list-heading"
    >
      <div className="collaboration-section-heading">
        <div>
          <h2 id="member-list-heading">Workspace members</h2>
          <p>People who can access this workspace.</p>
        </div>
        <span className="collaboration-count">
          {rows.data?.total ?? '—'} members
        </span>
      </div>
      <DirectorySearch
        id="member-search"
        label="Search members"
        state={state}
      />
      {rows.isPending ? (
        <PageSkeleton />
      ) : rows.isError ? (
        <DirectoryError
          error={rows.error}
          retry={() => {
            state.first();
            void rows.refetch();
          }}
        />
      ) : (
        <>
          {!rows.data.members.length ? (
            <StatusMessage title="No members match this search">
              Try another name or email address.
            </StatusMessage>
          ) : (
            <TableContainer label="Workspace members table">
              <Table>
                <TableCaption>
                  Workspace members, roles and available actions
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.data.members.map((member) => (
                    <TableRow key={member.id}>
                      <TableCell>
                        <Person
                          name={member.user.name}
                          detail={
                            <>
                              <span>{member.user.email}</span>
                              {member.teams.length > 0 && (
                                <span className="member-teams">
                                  {member.teams
                                    .slice(0, 3)
                                    .map((team) => team.name)
                                    .join(' · ')}
                                </span>
                              )}
                            </>
                          }
                        >
                          {member.id === context.access.membershipId && (
                            <Badge tone="accent">You</Badge>
                          )}
                        </Person>
                      </TableCell>
                      <TableCell>
                        <Badge>{member.role.name}</Badge>
                        {member.lastOwner && <small>Last owner</small>}
                      </TableCell>
                      <TableCell>
                        <Badge tone="success">Active</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="collaboration-row-actions">
                          {member.canChangeRole && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                setSelected({ member, action: 'role' })
                              }
                            >
                              Change role
                            </Button>
                          )}
                          {member.canRemove && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setSelected({ member, action: 'remove' })
                              }
                            >
                              Remove
                            </Button>
                          )}
                          {!member.canChangeRole && !member.canRemove && (
                            <span className="collaboration-muted">
                              {member.lastOwner
                                ? 'Owner required'
                                : 'Read only'}
                            </span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          <DirectoryPaging
            state={state}
            nextCursor={rows.data.nextCursor}
            label="Members"
          />
        </>
      )}
      {selected?.action === 'role' && (
        <MemberRoleDialog
          context={context}
          member={selected.member}
          close={() => setSelected(null)}
        />
      )}
      {selected?.action === 'remove' && (
        <MemberRemoveDialog
          context={context}
          member={selected.member}
          close={() => setSelected(null)}
        />
      )}
    </section>
  );
}
import { useDirectoryState } from './directory-state';
