import { useEffect, useState } from 'react';
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
} from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  organizationDetailsSchema,
  type OrganizationDetails,
} from '@crm/contracts';
import type { z } from 'zod';
import { AuthLayout } from '../../app/layouts/auth-layout';
import { AuthFeedback } from '../auth/auth-feedback';
import { AuthApiError, authSessionOptions } from '../auth/api';
import { WorkspaceAccess } from './workspace-access';
import { OnboardingDetails } from './onboarding-details';
import { OnboardingReview } from './onboarding-review';
import { currentZoneName } from '../settings/time-zones';
import { createOrganization } from './api';
import { changeWorkspace } from './queries';

export function OnboardingPage() {
  const auth = useQuery(authSessionOptions);
  const userId = auth.data?.user?.id ?? '';
  return <WorkspaceWizard key={userId} userId={userId} />;
}
function WorkspaceWizard({ userId }: { userId: string }) {
  const path = useLocation({ select: (location) => location.pathname });
  const navigate = useNavigate();
  const [details, setDetails] = useState<OrganizationDetails | null>(null);
  const [requestKey] = useState(() => crypto.randomUUID());
  const zone = currentZoneName(
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  const form = useForm<
    z.input<typeof organizationDetailsSchema>,
    unknown,
    OrganizationDetails
  >({
    resolver: zodResolver(organizationDetailsSchema),
    defaultValues: { name: '', slug: '', timeZone: zone },
  });
  const action = useMutation({
    mutationFn: (input: OrganizationDetails) =>
      createOrganization({ ...input, requestKey }),
    onSuccess: async () => {
      await changeWorkspace(userId, () => Promise.resolve());
      await navigate({ to: '/workspace', replace: true });
    },
    onError: (error) => {
      if (error instanceof AuthApiError && error.fields?.slug) {
        setDetails(null);
        form.setError('slug', { message: error.fields.slug });
      }
    },
  });
  useEffect(() => {
    if (!details && form.formState.errors.slug) form.setFocus('slug');
  }, [details, form]);
  return (
    <WorkspaceAccess>
      {({ directory }) =>
        path === '/onboarding' && directory.total > 0 ? (
          <Navigate
            to={directory.activeOrganization ? '/workspace' : '/workspaces'}
            replace
          />
        ) : (
          <AuthLayout
            title={
              details
                ? 'Review your workspace'
                : directory.total > 0
                  ? 'Create another workspace'
                  : 'Create your workspace'
            }
            description={
              details
                ? 'A quick check, then you’re ready to get started.'
                : 'A shared place for your team and its relationships. Start with the basics.'
            }
          >
            <ol
              className="onboarding-progress"
              aria-label="Workspace setup progress"
            >
              <li aria-current={!details ? 'step' : undefined}>
                <span>1</span>Workspace details
              </li>
              <li aria-current={details ? 'step' : undefined}>
                <span>2</span>Review & create
              </li>
            </ol>
            <AuthFeedback error={action.error} />
            {details ? (
              <OnboardingReview
                details={details}
                pending={action.isPending}
                onBack={() => {
                  action.reset();
                  setDetails(null);
                }}
                onCreate={() => action.mutate(details)}
              />
            ) : (
              <OnboardingDetails
                form={form}
                onReview={(input) => {
                  action.reset();
                  setDetails(input);
                }}
              />
            )}
            <p className="auth-footer">
              <Link to="/workspaces">View your workspaces</Link>
              <span aria-hidden="true"> · </span>
              <Link to="/settings/security">Account security</Link>
            </p>
            <p className="workspace-setup-footnote">
              You can leave setup and return whenever you’re ready. Nothing is
              saved until you create the workspace.
            </p>
          </AuthLayout>
        )
      }
    </WorkspaceAccess>
  );
}
