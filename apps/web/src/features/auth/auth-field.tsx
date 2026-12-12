import type { ComponentProps } from 'react';
import { TextField } from '@crm/ui';
import { PASSWORD_INPUT_LIMIT } from '@crm/contracts';

/** The shared text field, with the account password length limit applied. */
export function AuthField({
  maxLength,
  ...props
}: ComponentProps<typeof TextField>) {
  return (
    <TextField
      {...props}
      maxLength={
        maxLength ??
        (props.type === 'password' ? PASSWORD_INPUT_LIMIT : undefined)
      }
    />
  );
}
