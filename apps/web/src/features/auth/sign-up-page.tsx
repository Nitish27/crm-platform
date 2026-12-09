import { Link } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { registrationSchema, type Registration } from '@crm/contracts';
import { Button, StatusMessage } from '@crm/ui';
import { ArrowRight } from 'lucide-react';
import { AuthLayout } from '../../app/layouts/auth-layout';
import { AuthField } from './auth-field';
import { AuthFeedback } from './auth-feedback';
import { register as registerAccount } from './api';

export function SignUpPage() {
  const form = useForm<Registration>({
    resolver: zodResolver(registrationSchema),
    defaultValues: { name: '', email: '', password: '' },
  });
  const action = useMutation({
    mutationFn: registerAccount,
    onSuccess: () => form.reset(),
  });
  if (action.isSuccess)
    return (
      <AuthLayout
        title="Check your inbox"
        description="One more step to make this account yours."
      >
        <StatusMessage title="Look for a verification email">
          If this address can be registered, a verification link will arrive
          shortly. Open it to confirm your address before signing in.
        </StatusMessage>
        <div className="auth-next-actions">
          <Button asChild>
            <Link to="/verify-email">
              Verify or resend email <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Button>
          <Link to="/sign-in">Back to sign in</Link>
        </div>
      </AuthLayout>
    );
  return (
    <AuthLayout
      title="Make room for better connections"
      description="Create your account. Your next chapter starts here."
    >
      <form
        noValidate
        className="auth-form"
        onSubmit={form.handleSubmit((input) => action.mutate(input))}
      >
        <AuthField
          id="signup-name"
          label="Full name"
          autoComplete="name"
          maxLength={100}
          {...form.register('name')}
          error={form.formState.errors.name?.message}
        />
        <AuthField
          id="signup-email"
          label="Email address"
          type="email"
          autoComplete="email"
          maxLength={254}
          autoCapitalize="none"
          spellCheck={false}
          {...form.register('email')}
          error={form.formState.errors.email?.message}
        />
        <AuthField
          id="signup-password"
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="Use 15–128 characters. A memorable passphrase works well."
          {...form.register('password')}
          error={form.formState.errors.password?.message}
        />
        <AuthFeedback error={action.error} />
        <Button
          type="submit"
          className="auth-submit"
          disabled={action.isPending}
        >
          {action.isPending ? 'Creating account…' : 'Create account'}
          <ArrowRight size={16} aria-hidden="true" />
        </Button>
      </form>
      <p className="auth-footer">
        Already have an account? <Link to="/sign-in">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
