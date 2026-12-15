import type { ComponentProps } from 'react';
import { useFieldControl } from '../lib/field-control';
import { cn } from '../lib/utils';

export function Input({
  className,
  type = 'text',
  ...props
}: ComponentProps<'input'>) {
  const control = useFieldControl(props);
  return (
    <input
      data-slot="input"
      type={type}
      className={cn('ui-input', className)}
      {...control}
    />
  );
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  const control = useFieldControl(props);
  return (
    <textarea
      data-slot="textarea"
      className={cn('ui-input ui-textarea', className)}
      {...control}
    />
  );
}
