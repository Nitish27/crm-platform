import { useQuery } from '@tanstack/react-query';
import { Navigate } from '@tanstack/react-router';
import { authSessionOptions } from '../../features/auth/api';
import { FoundationPage } from '../../features/foundation/foundation-page';
import { PageSkeleton } from './page-skeleton';

/** Signed-in people start on Home. Everyone else sees the public overview. */
export function OverviewPage() {
  const auth = useQuery(authSessionOptions);
  if (auth.isPending) return <PageSkeleton />;
  if (auth.data?.user) return <Navigate to="/workspace" replace />;
  return <FoundationPage />;
}
