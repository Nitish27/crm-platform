import { useId, useMemo, type ReactNode } from 'react';
import { FieldContext } from '../lib/field-control';
import { cn } from '../lib/utils';
import { Label } from './label';

export type FieldProps = {
  id?: string | undefined;
  label: ReactNode;
  /** Adds "(optional)" to the label. */
  optional?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string | undefined;
};

/** Label, hint and error for exactly one control. */
export function Field({
  id,
  label,
  optional = false,
  hint,
  error,
  className,
  children,
}: FieldProps & { children: ReactNode }) {
  const generated = useId();
  const controlId = id ?? generated;
  const invalid = Boolean(error);
  const describedBy = invalid
    ? `${controlId}-error`
    : hint
      ? `${controlId}-hint`
      : undefined;
  const state = useMemo(
    () => ({ id: controlId, invalid, describedBy }),
    [controlId, invalid, describedBy],
  );
  return (
    <FieldContext.Provider value={state}>
      <div className={cn('ui-field', className)} data-slot="field">
        <Label htmlFor={controlId}>
          {label}
          {optional && <span className="ui-field-optional"> (optional)</span>}
        </Label>
        {children}
        {invalid ? (
          <p className="ui-field-error" id={`${controlId}-error`}>
            {error}
          </p>
        ) : (
          hint && (
            <p className="ui-field-hint" id={`${controlId}-hint`}>
              {hint}
            </p>
          )
        )}
      </div>
    </FieldContext.Provider>
  );
}
