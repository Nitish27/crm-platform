import type { ComponentProps } from 'react';
import { cn } from '../lib/utils';

/** One of a few filters above a list, with how many records it would show. */
export function FilterChip({
  pressed,
  count,
  children,
  className,
  ...props
}: Omit<ComponentProps<'button'>, 'type' | 'aria-pressed'> & {
  pressed: boolean;
  count?: string | undefined;
}) {
  return (
    <button
      type="button"
      data-slot="filter-chip"
      className={cn('ui-chip', className)}
      aria-pressed={pressed}
      {...props}
    >
      {children}
      {count !== undefined && (
        <>
          {' '}
          <span>{count}</span>
        </>
      )}
    </button>
  );
}
