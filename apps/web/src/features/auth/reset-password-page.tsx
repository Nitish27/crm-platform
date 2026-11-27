import { Link } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { newPasswordSchema } from '@crm/contracts';
import { z } from 'zod';
import { Button, StatusMessage } from '@crm/ui';
import { ArrowRight } from 'lucide-react';
import { AuthLayout } from '../../app/layouts/auth-layout';
import { AuthField } from './auth-field';
import { AuthFeedback } from './auth-feedback';
import { useLinkToken } from './use-link-token';
import { resetPassword } from './api';

const schema = z
  .object({
    password: newPasswordSchema,
    confirmation: z.string().transform((value) => value.normalize('NFC')),
  })
  .refine((value) => value.password === value.confirmation, {
    path: ['confirmation'],
    message: 'Passwords must match.',
  });
export function ResetPasswordPage() {
  const link = useLinkToken();
  return <ResetPasswordContent key={link.revision} {...link} />;
}
function ResetPasswordContent({
  token,
  clearToken,
}: ReturnType<typeof useLinkToken>) {
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirmation: '' },
  });
  const action = useMutation({
    mutationFn: (input: z.infer<typeof schema>) =>
      resetPassword(token, input.password),
    onSuccess: () => {
      clearToken();
      form.reset();
    },
  });
  if (action.isSuccess)
    return (
      <AuthLayout
        title="Password updated"
        description="A fresh start, with your account secured."
      >
        <StatusMessage
          tone="success"
          title="Your previous sessions have been signed out"
        >
          Sign in again with your new password. This reset link can no longer be
          used.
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
  if (!token)
    return (
      <AuthLayout
        title="Open your reset email"
        description="Use the private link from your latest password reset email."
      >
        <StatusMessage title="A reset link is needed">
          For your security, links are kept only while this page is open. Reopen
          your email link or request a new one.
        </StatusMessage>
        <div className="auth-next-actions">
          <Button asChild>
            <Link to="/forgot-password">Request a reset link</Link>
          </Button>
          <Link to="/sign-in">Back to sign in</Link>
        </div>
      </AuthLayout>
    );
  return (
    <AuthLayout
      title="Choose a new password"
      description="Make it memorable for you. Hard to guess for anyone else."
    >
      <form
        noValidate
        className="auth-form"
        onSubmit={form.handleSubmit((input) => action.mutate(input))}
      >
        <AuthField
          id="reset-password"
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="Use 15–128 characters."
          {...form.register('password')}
          error={form.formState.errors.password?.message}
        />
        <AuthField
          id="reset-confirmation"
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          {...form.register('confirmation')}
          error={form.formState.errors.confirmation?.message}
        />
        <AuthFeedback error={action.error} />
        <Button
          type="submit"
          className="auth-submit"
          disabled={action.isPending}
        >
          {action.isPending ? 'Updating password…' : 'Update password'}
        </Button>
      </form>
      <p className="auth-secondary-link">
        <Link to="/forgot-password">Request a new reset link</Link>
      </p>
    </AuthLayout>
  );
}
