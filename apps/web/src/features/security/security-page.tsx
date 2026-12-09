import { useState } from 'react';
import { Navigate, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { AccountUser, ActiveSession } from '@crm/contracts';
import { BadgeCheck, LockKeyhole, RefreshCw } from 'lucide-react';
import { Button, Skeleton, StatusMessage } from '@crm/ui';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { authSessionOptions, getSessions } from '../auth/api';
import { SessionList } from './session-list';
import { RevokeSessionDialog } from './revoke-session-dialog';
import { RevokeOthersDialog } from './revoke-others-dialog';
import { SettingsLayout } from '../settings/settings-layout';

export function SecurityPage() {
  const auth = useQuery(authSessionOptions);
  if (auth.isPending) return <PageSkeleton />;
  if (!auth.data && auth.isError)
    return (
      <StatusMessage
        tone="error"
        title="Unable to check your account"
        action={<Button onClick={() => void auth.refetch()}>Try again</Button>}
      >
        Check your connection and try again.
      </StatusMessage>
    );
  if (!auth.data?.user) return <Navigate to="/sign-in" replace />;
  return (
    <SettingsLayout>
      <SecurityContent user={auth.data.user} />
    </SettingsLayout>
  );
}
function SecurityContent({ user }: { user: AccountUser }) {
  const sessions = useQuery({
    queryKey: ['account', 'sessions', user.id],
    queryFn: ({ signal }) => getSessions(signal),
    retry: false,
    refetchOnWindowFocus: 'always',
  });
  const [selected, setSelected] = useState<ActiveSession | null>(null);
  return (
    <div className="security-page">
      <PageHeader
        eyebrow="YOUR ACCOUNT, PROTECTED"
        title="Account security"
        description="Know where you’re signed in. Stay in control of your account."
      />
      <section
        className="settings-section account-identity"
        aria-labelledby="account-heading"
      >
        <span className="account-identity-icon">
          <LockKeyhole size={24} aria-hidden="true" />
        </span>
        <div>
          <h2 id="account-heading">{user.name}</h2>
          <p className="account-email">{user.email}</p>
          <span className="verified-label">
            <BadgeCheck size={16} aria-hidden="true" />
            Email verified
          </span>
        </div>
        <Button asChild variant="secondary">
          <Link to="/forgot-password">Recover password</Link>
        </Button>
      </section>
      <section className="settings-section" aria-labelledby="sessions-heading">
        <div className="sessions-heading">
          <div>
            <h2 id="sessions-heading">Active sessions</h2>
            <p>End a session if you don’t recognize it or no longer use it.</p>
          </div>
          <div className="session-actions">
            <Button
              variant="ghost"
              size="sm"
              disabled={sessions.isFetching}
              onClick={() => void sessions.refetch()}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Refresh sessions
            </Button>
            <RevokeOthersDialog
              disabled={
                !sessions.data?.sessions.some((session) => !session.current)
              }
            />
          </div>
        </div>
        {sessions.isPending ? (
          <div role="status" aria-label="Loading active sessions">
            <Skeleton className="session-loading" />
            <Skeleton className="session-loading" />
          </div>
        ) : sessions.isError ? (
          <StatusMessage
            tone="error"
            title="Unable to load sessions"
            action={
              <Button
                variant="secondary"
                onClick={() => void sessions.refetch()}
              >
                Try again
              </Button>
            }
          >
            Check your connection and try again.
          </StatusMessage>
        ) : (
          <SessionList
            sessions={sessions.data.sessions}
            onRevoke={setSelected}
          />
        )}
        <p className="session-policy">
          Sessions end after 30 minutes without account activity or 8 hours
          after sign-in. Device names come from browser information.
        </p>
      </section>
      <p className="security-footnote">
        Password recovery signs out every existing session.{' '}
        <Link to="/forgot-password">Request a secure reset link</Link>
      </p>
      <RevokeSessionDialog
        session={selected}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
