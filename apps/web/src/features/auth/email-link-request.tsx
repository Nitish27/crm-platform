import { Link } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { emailRequestSchema } from '@crm/contracts';
import { Button, StatusMessage } from '@crm/ui';
import { ArrowLeft, Mail } from 'lucide-react';
import { AuthLayout } from '../../app/layouts/auth-layout';
import { AuthField } from './auth-field';
import { AuthFeedback } from './auth-feedback';
import { requestPasswordReset, requestVerification } from './api';

export function EmailLinkRequest({ kind }: { kind: 'verify' | 'reset' }) {
  const verify = kind === 'verify';
  const form = useForm<{ email: string }>({
    resolver: zodResolver(emailRequestSchema),
    defaultValues: { email: '' },
  });
  const action = useMutation({
    mutationFn: ({ email }: { email: string }) =>
      verify ? requestVerification(email) : requestPasswordReset(email),
  });
  return (
    <AuthLayout
      title={
        action.isSuccess
          ? 'Check your inbox'
          : verify
            ? 'Verify your email'
            : 'Forgot your password?'
      }
      description={
        action.isSuccess
          ? 'The next step will arrive by email.'
          : verify
            ? 'Confirm your address to keep your account yours.'
            : 'It happens. Let’s get you back to your work.'
      }
    >
      {action.isSuccess ? (
        <>
          <StatusMessage
            title={verify ? 'Verification requested' : 'Reset requested'}
          >
            {verify
              ? 'If this address needs verification, a new link will arrive shortly. Open the latest email to continue.'
              : 'If an account exists for this address, a password reset link will arrive shortly. Your password has not changed.'}
          </StatusMessage>
          <div className="auth-next-actions">
            <Button variant="secondary" onClick={() => action.reset()}>
              Use a different email
            </Button>
          </div>
        </>
      ) : (
        <form
          noValidate
          className="auth-form"
          onSubmit={form.handleSubmit((input) => action.mutate(input))}
        >
          <AuthField
            id={`request-${kind}-email`}
            label="Email address"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={254}
            {...form.register('email')}
            error={form.formState.errors.email?.message}
          />
          <AuthFeedback error={action.error} />
          <Button
            type="submit"
            className="auth-submit"
            disabled={action.isPending}
          >
            <Mail size={16} aria-hidden="true" />
            {action.isPending
              ? 'Requesting link…'
              : verify
                ? 'Send verification link'
                : 'Send reset link'}
          </Button>
        </form>
      )}
      <p className="auth-footer">
        <Link to="/sign-in">
          <ArrowLeft size={14} aria-hidden="true" /> Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
