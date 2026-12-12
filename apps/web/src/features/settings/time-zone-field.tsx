import type { ComponentProps } from 'react';
import { ComboboxField } from '@crm/ui';
import type { ControllerRenderProps } from 'react-hook-form';
import { timeZoneOptions, zoneLabel } from './time-zones';

type FieldProps = ComponentProps<typeof ComboboxField>;

/** Binds to a form with `useController({ name: 'timeZone', control })`. */
export function TimeZoneField({
  field: { ref, value = '', onChange, onBlur },
  ...props
}: Pick<
  FieldProps,
  'id' | 'label' | 'hint' | 'error' | 'optional' | 'disabled'
> & {
  field: Pick<ControllerRenderProps, 'onChange' | 'onBlur' | 'ref'> & {
    value?: string | undefined;
  };
}) {
  return (
    <ComboboxField
      {...props}
      ref={ref}
      value={value}
      onValueChange={onChange}
      onBlur={onBlur}
      selectedLabel={zoneLabel(value)}
      options={timeZoneOptions()}
      placeholder="Choose a time zone"
      searchPlaceholder="Search by city or UTC offset"
      emptyText="No matching time zones"
    />
  );
}
