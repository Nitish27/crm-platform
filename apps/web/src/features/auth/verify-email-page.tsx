import { Link } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { Button, StatusMessage } from '@crm/ui';
import { ArrowRight, BadgeCheck } from 'lucide-react';
import { AuthLayout } from '../../app/layouts/auth-layout';
import { AuthFeedback } from './auth-feedback';
import { EmailLinkRequest } from './email-link-request';
import { useLinkToken } from './use-link-token';
import { verifyEmail } from './api';

export function VerifyEmailPage() {
  const link = useLinkToken();
  return <VerificationContent key={link.revision} {...link} />;
}
function VerificationContent({
  token,
  clearToken,
}: ReturnType<typeof useLinkToken>) {
  const action = useMutation({
    mutationFn: verifyEmail,
    onSuccess: clearToken,
  });
  if (action.isSuccess)
    return (
      <AuthLayout
        title="Email verified"
        description="Your account is ready for a secure sign-in."
      >
        <StatusMessage tone="success" title="You’re all set">
          Your email address is confirmed. Sign in with the password you chose.
        </StatusMessage>
        <div className="auth-next-actions">
          <Button asChild>
            <Link to="/sign-in">
              Continue to sign in <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </AuthLayout>
    );
  if (!token) return <EmailLinkRequest kind="verify" />;
  return (
    <AuthLayout
      title="Verify your email"
      description="One small confirmation. A more secure account."
    >
      <div className="auth-symbol">
        <BadgeCheck size={28} aria-hidden="true" />
      </div>
      <p className="auth-explanation">
        Confirm that this email address belongs to you. The link can be used
        once and expires after 24 hours.
      </p>
      <AuthFeedback error={action.error} />
      <Button
        className="auth-submit"
        disabled={action.isPending}
        onClick={() => action.mutate(token)}
      >
        {action.isPending ? 'Verifying…' : 'Verify email'}
      </Button>
      <p className="auth-secondary-link">
        <button type="button" onClick={clearToken}>
          Request a new link
        </button>
      </p>
      <p className="auth-footer">
        If you reload this page, reopen the link in your email.
      </p>
    </AuthLayout>
  );
}
