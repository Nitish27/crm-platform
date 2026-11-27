import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { MemberView } from '@crm/contracts';
import { Button, StatusMessage } from '@crm/ui';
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
            <div
              className="collaboration-table-scroll"
              tabIndex={0}
              role="region"
              aria-label="Workspace members table"
            >
              <table className="collaboration-table">
                <caption className="sr-only">
                  Workspace members, roles and available actions
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Member</th>
                    <th scope="col">Role</th>
                    <th scope="col">Status</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.data.members.map((member) => (
                    <tr key={member.id}>
                      <td>
                        <strong>
                          {member.user.name}
                          {member.id === context.access.membershipId && (
                            <span className="collaboration-you">You</span>
                          )}
                        </strong>
                        <span>{member.user.email}</span>
                        {member.teams.length > 0 && (
                          <small>
                            {member.teams
                              .slice(0, 3)
                              .map((team) => team.name)
                              .join(' · ')}
                          </small>
                        )}
                      </td>
                      <td>
                        <span className="workspace-role">
                          {member.role.name}
                        </span>
                        {member.lastOwner && <small>Last owner</small>}
                      </td>
                      <td>
                        <span className="collaboration-status">Active</span>
                      </td>
                      <td>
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
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
