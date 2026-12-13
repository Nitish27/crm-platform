import type { ComponentProps } from 'react';
import { cn } from '../lib/utils';

/** Scrolls sideways inside a named region, so wide tables never move the page. */
export function TableContainer({
  label,
  flush = false,
  className,
  ...props
}: Omit<ComponentProps<'div'>, 'role' | 'aria-label'> & {
  label: string;
  /** Fills a panel from edge to edge. The panel sets `--table-inset`. */
  flush?: boolean;
}) {
  return (
    <div
      data-slot="table-container"
      className={cn('ui-table-container', className)}
      data-flush={flush}
      role="region"
      aria-label={label}
      tabIndex={0}
      {...props}
    />
  );
}

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <table data-slot="table" className={cn('ui-table', className)} {...props} />
  );
}

export function TableCaption({
  className,
  ...props
}: ComponentProps<'caption'>) {
  return <caption className={cn('sr-only', className)} {...props} />;
}

export function TableHeader(props: ComponentProps<'thead'>) {
  return <thead {...props} />;
}

export function TableBody(props: ComponentProps<'tbody'>) {
  return <tbody {...props} />;
}

export function TableRow(props: ComponentProps<'tr'>) {
  return <tr {...props} />;
}

type Align = { align?: 'start' | 'end' };

/** A column heading, or a row heading with `scope="row"`. */
export function TableHead({
  className,
  scope = 'col',
  align = 'start',
  ...props
}: Omit<ComponentProps<'th'>, 'align'> & Align) {
  return (
    <th
      scope={scope}
      data-align={align}
      className={cn('ui-table-head', className)}
      {...props}
    />
  );
}

export function TableCell({
  className,
  align = 'start',
  ...props
}: Omit<ComponentProps<'td'>, 'align'> & Align) {
  return (
    <td
      data-align={align}
      className={cn('ui-table-cell', className)}
      {...props}
    />
  );
}
