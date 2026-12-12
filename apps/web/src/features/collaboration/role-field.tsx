import type { ComponentProps } from 'react';
import type { WorkspaceRole } from '@crm/contracts';
import { SelectField } from '@crm/ui';

export function RoleField({
  roles,
  label = 'Role',
  ...props
}: Omit<ComponentProps<typeof SelectField>, 'label' | 'options'> & {
  roles: WorkspaceRole[];
  label?: string;
}) {
  return (
    <SelectField
      {...props}
      label={label}
      options={roles.map(({ id, name }) => ({ value: id, label: name }))}
    />
  );
}
