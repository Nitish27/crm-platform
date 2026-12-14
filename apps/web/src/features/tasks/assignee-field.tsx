import { useQuery } from '@tanstack/react-query';
import { ComboboxField } from '@crm/ui';
import { useSearchInput } from '../../app/use-search-input';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { membersOptions } from '../collaboration/queries';
import type { Person } from './task-groups';

/** Finds a member who can do a task. Viewers cannot, so they are left out. */
export function AssigneeField({
  context,
  value,
  disabled = false,
  onChange,
}: {
  context: CollaborationContext;
  value: Person | null;
  disabled?: boolean;
  onChange: (person: Person | null) => void;
}) {
  const { input, setInput, search, settling } = useSearchInput();
  const { membershipId, permissions } = context.access;
  const canAssign = permissions.includes('crm.assign');
  const label = ({ id, name }: Person) =>
    id === membershipId ? `${name} (you)` : name;
  const members = useQuery({
    ...membersOptions(context, search),
    enabled: canAssign,
  });
  return (
    <ComboboxField
      label="Assignee"
      disabled={disabled || !canAssign}
      value={value?.id ?? ''}
      selectedLabel={value ? label(value) : undefined}
      placeholder="Unassigned"
      clearLabel="Unassigned"
      searchPlaceholder="Search members"
      options={(members.data?.members ?? [])
        .filter(({ role }) => role.key !== 'VIEWER')
        .map(({ id, user }) => ({
          value: id,
          label: label({ id, name: user.name }),
          description: user.email,
        }))}
      search={input}
      onSearchChange={setInput}
      loading={canAssign && (settling || members.isPending)}
      loadError={members.error?.message}
      hasMore={Boolean(members.data?.nextCursor)}
      onValueChange={(id) => {
        const member = members.data?.members.find((entry) => entry.id === id);
        if (id && !member) return;
        onChange(member ? { id, name: member.user.name } : null);
      }}
    />
  );
}
