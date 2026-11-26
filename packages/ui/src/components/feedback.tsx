import type { ComponentProps, ReactNode } from 'react';
import { CircleAlert, CircleCheck, Inbox } from 'lucide-react';
import { cn } from '../lib/utils';

export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('ui-skeleton', className)}
      aria-hidden="true"
      {...props}
    />
  );
}

export function StatusMessage({
  title,
  children,
  tone = 'info',
  action,
}: {
  title: string;
  children?: ReactNode;
  tone?: 'info' | 'success' | 'warning' | 'error';
  action?: ReactNode;
}) {
  const Icon = tone === 'success' ? CircleCheck : CircleAlert;
  return (
    <div
      className={`ui-status ui-status-${tone}`}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <Icon size={18} aria-hidden="true" />
      <div>
        <p className="ui-status-title">{title}</p>
        {children && <div className="ui-status-description">{children}</div>}
        {action}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="ui-empty">
      <span className="ui-empty-icon">
        <Inbox size={22} aria-hidden="true" />
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}
