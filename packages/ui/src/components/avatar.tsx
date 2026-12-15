import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = Array.from(words[0] ?? '')[0] ?? '?';
  const last = words.length > 1 ? Array.from(words.at(-1)!)[0] : '';
  return (first + last).toUpperCase();
}

/** Initials for a person or company. Decorative: show the name beside it. */
export function Avatar({
  name,
  size = 'default',
  className,
}: {
  name: string;
  size?: 'sm' | 'default' | 'lg';
  className?: string;
}) {
  return (
    <span
      data-slot="avatar"
      data-size={size}
      className={cn('ui-avatar', className)}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

/** A person with their initials, name and one quieter line underneath. */
export function Person({
  name,
  detail,
  children,
}: {
  name: string;
  detail?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="ui-person">
      <Avatar name={name} />
      <div>
        <strong>{name}</strong>
        {children}
        {detail && <small>{detail}</small>}
      </div>
    </div>
  );
}
