import { useState, type ComponentProps } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from './button';
import { Combobox } from './combobox';
import { DatePicker } from './date-picker';
import { Field, type FieldProps } from './field';
import { Input, Textarea } from './input';
import { Select } from './select';

type WithField<T> = Omit<T, keyof FieldProps> & FieldProps;

function split<T extends FieldProps>(props: T) {
  const { label, optional, hint, error, className, ...control } = props;
  const { id } = control;
  return {
    field: { id, label, optional, hint, error, className } as FieldProps,
    control,
  };
}

export function TextField({
  type = 'text',
  ...props
}: WithField<ComponentProps<typeof Input>>) {
  const [visible, setVisible] = useState(false);
  const { field, control } = split(props);
  if (type !== 'password')
    return (
      <Field {...field}>
        <Input {...control} type={type} />
      </Field>
    );
  return (
    <Field {...field}>
      <span className="ui-password">
        <Input {...control} type={visible ? 'text' : 'password'} />
        <Button
          variant="ghost"
          size="icon"
          className="ui-password-toggle"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? (
            <EyeOff size={17} aria-hidden="true" />
          ) : (
            <Eye size={17} aria-hidden="true" />
          )}
        </Button>
      </span>
    </Field>
  );
}

export function TextareaField(
  props: WithField<ComponentProps<typeof Textarea>>,
) {
  const { field, control } = split(props);
  return (
    <Field {...field}>
      <Textarea {...control} />
    </Field>
  );
}

export function SelectField(props: WithField<ComponentProps<typeof Select>>) {
  const { field, control } = split(props);
  return (
    <Field {...field}>
      <Select {...control} />
    </Field>
  );
}

export function DateField(props: WithField<ComponentProps<typeof DatePicker>>) {
  const { field, control } = split(props);
  return (
    <Field {...field}>
      <DatePicker {...control} />
    </Field>
  );
}

/** `error` describes an invalid value; `loadError` a failed search. */
export function ComboboxField({
  loadError,
  ...props
}: WithField<Omit<ComponentProps<typeof Combobox>, 'error'>> & {
  loadError?: string | undefined;
}) {
  const { field, control } = split(props);
  return (
    <Field {...field}>
      <Combobox {...control} error={loadError} />
    </Field>
  );
}
