import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type Login } from '@crm/contracts';
import { Button } from '@crm/ui';
import { ArrowRight } from 'lucide-react';
import { AuthLayout } from '../../app/layouts/auth-layout';
import { AuthField } from './auth-field';
import { AuthFeedback } from './auth-feedback';
import { login } from './api';
import { useInvitationFlow } from '../invitations/invitation-flow';

export function SignInPage() {
  const navigate = useNavigate();
  const form = useForm<Login>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const action = useMutation({
    mutationFn: login,
    onSuccess: () => {
      form.reset();
      void navigate({
        to: useInvitationFlow.getState().token
          ? '/accept-invitation'
          : '/workspace',
      });
    },
  });
  return (
    <AuthLayout
      title="Welcome back"
      description="A little closer to your customers. A little more in control."
    >
      <form
        noValidate
        className="auth-form"
        onSubmit={form.handleSubmit((input) => action.mutate(input))}
      >
        <AuthField
          id="signin-email"
          label="Email address"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          {...form.register('email')}
          error={form.formState.errors.email?.message}
        />
        <AuthField
          id="signin-password"
          label="Password"
          type="password"
          autoComplete="current-password"
          {...form.register('password')}
          error={form.formState.errors.password?.message}
        />
        <div className="auth-inline-link">
          <Link to="/forgot-password">Forgot password?</Link>
        </div>
        <AuthFeedback error={action.error} />
        <Button
          type="submit"
          className="auth-submit"
          disabled={action.isPending}
        >
          {action.isPending ? 'Signing in…' : 'Sign in'}
          <ArrowRight size={16} aria-hidden="true" />
        </Button>
      </form>
      <p className="auth-footer">
        New here? <Link to="/sign-up">Create an account</Link>
      </p>
      <p className="auth-secondary-link">
        <Link to="/verify-email">Need to verify your email?</Link>
      </p>
    </AuthLayout>
  );
}
