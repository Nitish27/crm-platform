import type { WorkspaceRole } from '@crm/contracts';
import { Label } from '@crm/ui';
import type { ComponentProps } from 'react';

export function RoleField({
  roles,
  error,
  id,
  label = 'Role',
  ...props
}: ComponentProps<'select'> & {
  roles: WorkspaceRole[];
  error?: string | undefined;
  label?: string;
}) {
  return (
    <div className="auth-field">
      <Label htmlFor={id}>{label}</Label>
      <select
        {...props}
        id={id}
        className="workspace-select"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
      >
        {roles.map((role) => (
          <option key={role.id} value={role.id}>
            {role.name}
          </option>
        ))}
      </select>
      {error && (
        <p className="auth-field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
