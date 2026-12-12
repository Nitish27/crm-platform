import { createContext, useContext } from 'react';

type FieldState = {
  id: string;
  invalid: boolean;
  describedBy: string | undefined;
};
export const FieldContext = createContext<FieldState | null>(null);

type ControlProps = {
  id?: string | undefined;
  'aria-invalid'?: unknown;
  'aria-describedby'?: string | undefined;
};

/** Adds the surrounding Field's id, error and hint wiring to a control. */
export function useFieldControl<T extends ControlProps>(props: T) {
  const field = useContext(FieldContext);
  if (!field) return props;
  const describedBy = [props['aria-describedby'], field.describedBy]
    .filter(Boolean)
    .join(' ');
  return {
    ...props,
    id: props.id ?? field.id,
    'aria-invalid': field.invalid || props['aria-invalid'],
    'aria-describedby': describedBy || undefined,
  } as T;
}
