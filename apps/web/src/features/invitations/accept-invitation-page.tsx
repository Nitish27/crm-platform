import { useEffect } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, StatusMessage } from '@crm/ui';
import {
  invitationAcceptedSchema,
  invitationPreviewSchema,
} from '@crm/contracts';
import { Building2, ArrowRight } from 'lucide-react';
import { AuthLayout } from '../../app/layouts/auth-layout';
import { authSessionOptions, authenticatedMutation } from '../auth/api';
import { AuthFeedback } from '../auth/auth-feedback';
import { useLinkToken } from '../auth/use-link-token';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { refreshCollaboration } from '../collaboration/queries';
import { clearInvitationFlow, useInvitationFlow } from './invitation-flow';

export function AcceptInvitationPage() {
  const link = useLinkToken();
  const saved = useInvitationFlow((state) => state.token);
  const auth = useQuery(authSessionOptions);
  useEffect(() => {
    if (link.token || link.revision > 0)
      useInvitationFlow.setState({ token: link.token });
  }, [link.token, link.revision]);
  const token = link.token || saved;
  if (auth.isPending) return <PageSkeleton />;
  if (!token)
    return (
      <AuthLayout
        title="Invitation unavailable"
        description="Open the original invitation email to continue."
      >
        <StatusMessage title="A valid invitation link is needed">
          Ask a workspace administrator for a new invitation if the link has
          expired or was revoked.
        </StatusMessage>
        <p className="auth-footer">
          <Link to="/workspace">View your workspaces</Link>
        </p>
      </AuthLayout>
    );
  if (auth.isError && !auth.data)
    return (
      <AuthLayout
        title="Check your invitation"
        description="We couldn’t check your account."
      >
        <StatusMessage
          tone="error"
          title="Connection unavailable"
          action={
            <Button onClick={() => void auth.refetch()}>Try again</Button>
          }
        >
          Check your connection and try again.
        </StatusMessage>
      </AuthLayout>
    );
  if (!auth.data?.user)
    return (
      <AuthLayout
        title="You’re invited"
        description="Sign in with the email address that received this invitation."
      >
        <div className="invitation-intro">
          <span className="workspace-icon">
            <Building2 size={25} aria-hidden="true" />
          </span>
          <p>
            Join your team’s workspace after verifying your account and
            reviewing the invitation.
          </p>
        </div>
        <div className="auth-next-actions">
          <Button asChild>
            <Link to="/sign-in">
              Sign in to accept
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Button>
          <Link to="/sign-up">Create an account</Link>
        </div>
        <p className="workspace-setup-footnote">
          If you verify your email in another tab, return here to sign in. You
          can always reopen the original invitation email.
        </p>
      </AuthLayout>
    );
  return (
    <InvitationReview
      key={`${auth.data.user.id}:${token}`}
      userId={auth.data.user.id}
      email={auth.data.user.email}
      token={token}
      clear={() => {
        link.clearToken();
        clearInvitationFlow();
      }}
    />
  );
}
function InvitationReview({
  userId,
  email,
  token,
  clear,
}: {
  userId: string;
  email: string;
  token: string;
  clear: () => void;
}) {
  const navigate = useNavigate();
  const preview = useMutation({
    mutationFn: () =>
      authenticatedMutation(
        'invitations/inspect',
        { token },
        invitationPreviewSchema,
      ),
  });
  const accept = useMutation({
    mutationFn: () =>
      authenticatedMutation(
        'invitations/accept',
        { token },
        invitationAcceptedSchema,
      ),
    onSuccess: async () => {
      clear();
      await refreshCollaboration(userId);
      await navigate({ to: '/workspace', replace: true });
    },
  });
  return (
    <AuthLayout
      title={
        preview.data ? `Join ${preview.data.name}` : 'Review your invitation'
      }
      description={`Signed in as ${email}.`}
    >
      {preview.data ? (
        <div className="workspace-review">
          <div className="workspace-review-title">
            <span className="workspace-icon">
              <Building2 size={23} aria-hidden="true" />
            </span>
            <div>
              <strong>{preview.data.name}</strong>
              <span>{preview.data.slug}</span>
            </div>
          </div>
          <dl className="workspace-review-details">
            <div>
              <dt>Your invited role</dt>
              <dd>{preview.data.role}</dd>
            </div>
            <div>
              <dt>Invitation expires</dt>
              <dd>
                {new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(
                  new Date(preview.data.expiresAt),
                )}
              </dd>
            </div>
          </dl>
          <p className="workspace-review-note">
            Accepting joins this workspace. If you are already a member, your
            existing role will be retained.
          </p>
          <AuthFeedback error={accept.error} />
          <Button
            className="auth-submit"
            disabled={accept.isPending}
            onClick={() => accept.mutate()}
          >
            {accept.isPending ? 'Joining workspace…' : 'Accept invitation'}
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <>
          <p className="workspace-review-note">
            Only the verified account this invitation was sent to can review and
            accept it.
          </p>
          <AuthFeedback error={preview.error} />
          <Button
            className="auth-submit"
            disabled={preview.isPending}
            onClick={() => preview.mutate()}
          >
            {preview.isPending ? 'Checking invitation…' : 'Review invitation'}
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
        </>
      )}
      <p className="auth-footer">
        <Link to="/workspace" onClick={clear}>
          View your workspaces
        </Link>
        <span aria-hidden="true"> · </span>
        <Link to="/settings/security">Account security</Link>
      </p>
    </AuthLayout>
  );
}
