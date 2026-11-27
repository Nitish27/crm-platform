import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { InvitationView } from '@crm/contracts';
import { Button, StatusMessage } from '@crm/ui';
import type { CollaborationContext } from './collaboration-access';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { invitationsOptions } from './queries';
import {
  DirectoryError,
  DirectoryPaging,
  DirectorySearch,
} from './directory-controls';
import { InvitationActions } from './invitation-actions';

const labels = {
  PENDING: 'Pending',
  EXPIRED: 'Expired',
  ACCEPTED: 'Accepted',
  REVOKED: 'Revoked',
};
export function InvitationList({ context }: { context: CollaborationContext }) {
  const state = useDirectoryState();
  const rows = useQuery(
    invitationsOptions(context, state.search, state.cursor),
  );
  const [selected, setSelected] = useState<{
    invitation: InvitationView;
    operation: 'resend' | 'revoke';
  } | null>(null);
  return (
    <section
      className="collaboration-section"
      aria-labelledby="invitation-list-heading"
    >
      <div className="collaboration-section-heading">
        <div>
          <h2 id="invitation-list-heading">Invitations</h2>
          <p>Review pending invitations and their current status.</p>
        </div>
        <span className="collaboration-count">
          {rows.data?.total ?? '—'} invitations
        </span>
      </div>
      <DirectorySearch
        id="invitation-search"
        label="Search invitations"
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
          {!rows.data.invitations.length ? (
            <StatusMessage title="No invitations to show">
              Invite a colleague when you’re ready to work together.
            </StatusMessage>
          ) : (
            <div
              className="collaboration-table-scroll"
              tabIndex={0}
              role="region"
              aria-label="Workspace invitations table"
            >
              <table className="collaboration-table">
                <caption className="sr-only">
                  Workspace invitations and available actions
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Email / role</th>
                    <th scope="col">Status</th>
                    <th scope="col">Expires</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.data.invitations.map((invitation) => (
                    <tr key={invitation.id}>
                      <td>
                        <strong>{invitation.email}</strong>
                        <span>
                          {invitation.role.name} · Invited by{' '}
                          {invitation.inviterName}
                        </span>
                      </td>
                      <td>
                        <span
                          className="collaboration-status"
                          data-status={invitation.status}
                        >
                          {labels[invitation.status]}
                        </span>
                      </td>
                      <td>
                        {new Intl.DateTimeFormat('en', {
                          dateStyle: 'medium',
                        }).format(new Date(invitation.expiresAt))}
                      </td>
                      <td>
                        <div className="collaboration-row-actions">
                          {invitation.canResend && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                setSelected({ invitation, operation: 'resend' })
                              }
                            >
                              Resend invitation
                            </Button>
                          )}
                          {invitation.canRevoke && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setSelected({ invitation, operation: 'revoke' })
                              }
                            >
                              Revoke invitation
                            </Button>
                          )}
                          {!invitation.canResend && !invitation.canRevoke && (
                            <span className="collaboration-muted">
                              No actions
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
            label="Invitations"
          />
        </>
      )}
      {selected && (
        <InvitationActions
          context={context}
          invitation={selected.invitation}
          operation={selected.operation}
          close={() => setSelected(null)}
        />
      )}
    </section>
  );
}
import { useDirectoryState } from './directory-state';
