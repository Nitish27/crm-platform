import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Button, Skeleton } from '@crm/ui';
import { currentData } from '../../app/current-data';

/** One titled panel. Its data loads and fails on its own. */
export function Widget({
  id,
  title,
  info,
  actions,
  children,
}: {
  id: string;
  title: string;
  /** An explanation beside the title, as an InfoTip. */
  info?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const heading = `dashboard-${id}`;
  return (
    <section className="dash-widget" data-widget={id} aria-labelledby={heading}>
      <header>
        <div className="dash-widget-title">
          <h2 id={heading} tabIndex={-1}>
            {title}
          </h2>
          {info}
        </div>
        {actions && <div className="dash-widget-actions">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

/**
 * Shows a query's result, its skeleton or its error. A refresh keeps the last
 * result on screen, dimmed only when the filters changed.
 */
export function WidgetData<T>({
  query,
  loading,
  height = 220,
  children,
}: {
  query: UseQueryResult<T>;
  /** What is loading, for screen readers. */
  loading: string;
  height?: number;
  children: (data: T) => ReactNode;
}) {
  const data = currentData(query);
  const retry = (
    <Button
      size="sm"
      variant="secondary"
      disabled={query.isFetching}
      onClick={() => void query.refetch()}
    >
      Try again
    </Button>
  );
  if (query.isPending)
    return (
      <div role="status" aria-label={`Loading ${loading}`}>
        <Skeleton style={{ height }} />
      </div>
    );
  if (data === undefined)
    return (
      <div className="dash-error" role="alert" style={{ minHeight: height }}>
        <p>{query.error?.message}</p>
        {retry}
      </div>
    );
  return (
    <div className="dash-data" aria-busy={query.isPlaceholderData}>
      {query.isError && (
        <div className="dash-stale" role="alert">
          <p>These are the last loaded numbers. The refresh failed.</p>
          {retry}
        </div>
      )}
      {children(data)}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="dash-empty">{children}</p>;
}
