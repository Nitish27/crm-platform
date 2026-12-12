import { useQuery } from '@tanstack/react-query';
import { ComboboxField } from '@crm/ui';
import { useSearchInput } from '../../app/use-search-input';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { membersOptions } from '../collaboration/queries';
import { leadsOptions } from '../crm/queries';

type PickerProps = {
  context: CollaborationContext;
  id: string;
  value: string;
  onChange: (id: string) => void;
};

export function WorkflowLeadPicker({
  context,
  id,
  value,
  onChange,
}: PickerProps) {
  const { input, setInput, search, settling } = useSearchInput();
  const leads = useQuery(leadsOptions(context, search));
  return (
    <ComboboxField
      id={id}
      label="Lead"
      value={value}
      onValueChange={onChange}
      selectedLabel="Current selection"
      placeholder="Choose a lead"
      searchPlaceholder="Search leads"
      search={input}
      onSearchChange={setInput}
      loading={leads.isPending || settling}
      loadError={leads.error?.message}
      hasMore={Boolean(leads.data?.nextCursor)}
      options={(leads.data?.leads ?? [])
        .filter((lead) => lead.status !== 'CONVERTED')
        .map((lead) => ({
          value: lead.id,
          label: [lead.firstName, lead.lastName].filter(Boolean).join(' '),
          description: lead.companyName ?? undefined,
        }))}
    />
  );
}

export function WorkflowMemberPicker({
  context,
  id,
  value,
  onChange,
}: PickerProps) {
  const { input, setInput, search, settling } = useSearchInput();
  const members = useQuery(membersOptions(context, search));
  return (
    <ComboboxField
      id={id}
      label="Assign to"
      value={value}
      onValueChange={onChange}
      selectedLabel="Current selection"
      placeholder="Choose a member"
      searchPlaceholder="Search members"
      search={input}
      onSearchChange={setInput}
      loading={members.isPending || settling}
      loadError={members.error?.message}
      hasMore={Boolean(members.data?.nextCursor)}
      options={(members.data?.members ?? []).map((member) => ({
        value: member.id,
        label: member.user.name,
        description: member.user.email,
      }))}
    />
  );
}
