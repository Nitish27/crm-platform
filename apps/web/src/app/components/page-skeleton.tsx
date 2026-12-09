import { Skeleton } from '@crm/ui';

export function PageSkeleton() {
  return (
    <div className="page-loading" role="status" aria-label="Loading page">
      <span className="sr-only">Loading page…</span>
      <Skeleton className="skeleton-heading" />
      <Skeleton className="skeleton-description" />
      <div className="skeleton-panel">
        <Skeleton />
        <Skeleton />
        <Skeleton />
      </div>
    </div>
  );
}
