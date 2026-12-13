import { RadioGroup } from 'radix-ui';
import { cn } from '../lib/utils';

/** A few choices that change the view at once, such as Value or Deals. */
export function Segmented<Value extends string>({
  label,
  value,
  options,
  onValueChange,
  className,
}: {
  label: string;
  value: Value;
  options: readonly { value: Value; label: string; disabled?: boolean }[];
  onValueChange: (value: Value) => void;
  className?: string;
}) {
  return (
    <RadioGroup.Root
      className={cn('ui-segmented', className)}
      aria-label={label}
      orientation="horizontal"
      value={value}
      onValueChange={(next) => onValueChange(next as Value)}
    >
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          disabled={option.disabled ?? false}
          className="ui-segment"
        >
          {option.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
