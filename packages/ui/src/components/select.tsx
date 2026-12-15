import type { ComponentProps } from 'react';
import { ChevronDown } from 'lucide-react';
import { useFieldControl } from '../lib/field-control';
import { cn } from '../lib/utils';

export type SelectOption = {
  value: string | number;
  label: string;
  disabled?: boolean;
};

type SelectProps = Omit<ComponentProps<'select'>, 'multiple' | 'size'> & {
  options?: readonly SelectOption[];
  /** First choice with an empty value, such as "All owners". */
  placeholder?: string;
  /** Keeps the placeholder visible but stops it being chosen again. */
  placeholderDisabled?: boolean;
  onValueChange?: (value: string) => void;
};

/** A native select, so forms, typing to select and phone pickers keep working. */
export function Select({
  className,
  options = [],
  placeholder,
  placeholderDisabled = false,
  onValueChange,
  onChange,
  children,
  ...props
}: SelectProps) {
  const control = useFieldControl(props);
  return (
    <span className={cn('ui-select', className)}>
      <select
        data-slot="select"
        className="ui-input ui-select-control"
        onChange={(event) => {
          onChange?.(event);
          onValueChange?.(event.currentTarget.value);
        }}
        {...control}
      >
        {placeholder !== undefined && (
          <option value="" disabled={placeholderDisabled}>
            {placeholder}
          </option>
        )}
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
        {children}
      </select>
      <ChevronDown size={16} aria-hidden="true" />
    </span>
  );
}
