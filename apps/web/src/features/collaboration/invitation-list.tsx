import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { InvitationView } from '@crm/contracts';
import {
  Badge,
  Button,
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
const tones = {
  PENDING: 'info',
  EXPIRED: 'neutral',
  ACCEPTED: 'success',
  REVOKED: 'neutral',
} as const;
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
            <TableContainer label="Workspace invitations table">
              <Table>
                <TableCaption>
                  Workspace invitations and available actions
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Email / role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.data.invitations.map((invitation) => (
                    <TableRow key={invitation.id}>
                      <TableCell>
                        <strong>{invitation.email}</strong>
                        <small>
                          {invitation.role.name} · Invited by{' '}
                          {invitation.inviterName}
                        </small>
                      </TableCell>
                      <TableCell>
                        <Badge tone={tones[invitation.status]}>
                          {labels[invitation.status]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {new Intl.DateTimeFormat('en', {
                          dateStyle: 'medium',
                        }).format(new Date(invitation.expiresAt))}
                      </TableCell>
                      <TableCell>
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
