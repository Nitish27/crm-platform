import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { cn } from '../lib/utils';

type CheckboxProps = Omit<ComponentProps<'input'>, 'type'> & {
  /** Shows the mixed state, for example when only some rows are selected. */
  indeterminate?: boolean;
  onCheckedChange?: (checked: boolean) => void;
};

export function Checkbox({
  className,
  indeterminate = false,
  onCheckedChange,
  onChange,
  ref,
  ...props
}: CheckboxProps) {
  const element = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (element.current) element.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      data-slot="checkbox"
      type="checkbox"
      className={cn('ui-checkbox', className)}
      ref={(node) => {
        element.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
      onChange={(event) => {
        onChange?.(event);
        onCheckedChange?.(event.currentTarget.checked);
      }}
      {...props}
    />
  );
}

export function CheckboxField({
  label,
  className,
  ...props
}: CheckboxProps & { label: ReactNode }) {
  return (
    <label className={cn('ui-checkbox-field', className)}>
      <Checkbox {...props} />
      <span>{label}</span>
    </label>
  );
}
