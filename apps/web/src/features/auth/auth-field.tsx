import { useState, type ComponentProps } from 'react';
import { Button, Input, Label } from '@crm/ui';
import { Eye, EyeOff } from 'lucide-react';
import { PASSWORD_INPUT_LIMIT } from '@crm/contracts';

type Props = ComponentProps<typeof Input> & {
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
};
export function AuthField({
  label,
  error,
  hint,
  id,
  type = 'text',
  maxLength = type === 'password' ? PASSWORD_INPUT_LIMIT : undefined,
  ...props
}: Props) {
  const [visible, setVisible] = useState(false);
  const password = type === 'password';
  return (
    <div className="auth-field">
      <Label htmlFor={id}>{label}</Label>
      <div className="auth-input-wrap">
        <Input
          {...props}
          maxLength={maxLength}
          id={id}
          type={password && visible ? 'text' : type}
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? `${id}-error` : hint ? `${id}-hint` : undefined
          }
        />
        {password && (
          <Button
            variant="ghost"
            size="icon"
            className="password-toggle"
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
        )}
      </div>
      {hint && !error && (
        <p className="auth-field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="auth-field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
