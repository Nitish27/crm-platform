import type { ReactNode } from 'react';
import { Button, Skeleton } from '@crm/ui';
import type { useTaskGroup } from './use-task-board';

type Group = ReturnType<typeof useTaskGroup>;

/** Loading, failure and paging, the same for a column and a list section. */
export function TaskGroupBody({
  title,
  empty,
  group: { query, ready, tasks },
  children,
}: {
  title: string;
  empty: string;
  group: Group;
  children: ReactNode;
}) {
  if (!ready)
    return query.isError ? (
      <div className="task-error" role="alert">
        <p>{query.error.message}</p>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => void query.refetch()}
        >
          Try again
        </Button>
      </div>
    ) : (
      <div role="status" aria-label={`Loading ${title}`}>
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="task-loading" />
        ))}
      </div>
    );
  return (
    <>
      {query.isRefetchError && (
        <p className="task-note" role="status">
          Could not refresh. These are the last loaded tasks.
        </p>
      )}
      {tasks.length ? children : <p className="task-empty">{empty}</p>}
      {query.hasNextPage && (
        <Button
          size="sm"
          variant="ghost"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? 'Loading…' : 'Show more'}
          <span className="sr-only"> in {title}</span>
        </Button>
      )}
    </>
  );
}
