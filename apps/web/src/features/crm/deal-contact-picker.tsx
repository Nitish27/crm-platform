import { useQuery } from '@tanstack/react-query';
import { ComboboxField } from '@crm/ui';
import { useSearchInput } from '../../app/use-search-input';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { contactsOptions } from './queries';

export type ContactChoice = { id: string; name: string };

export function DealContactPicker({
  context,
  selected,
  change,
  searchId = 'deal-contact-search',
  recipient = false,
}: {
  context: CollaborationContext;
  selected: ContactChoice | null;
  change: (value: ContactChoice | null) => void;
  searchId?: string;
  recipient?: boolean;
}) {
  const { input, setInput, search, settling } = useSearchInput();
  const result = useQuery(contactsOptions(context, search));
  const options = (result.data?.contacts ?? []).map((contact) => ({
    value: contact.id,
    label: [contact.firstName, contact.lastName].filter(Boolean).join(' '),
    description: contact.email ?? undefined,
  }));
  return (
    <ComboboxField
      id={searchId}
      label={recipient ? 'Recipient' : 'Contact'}
      optional={!recipient}
      value={selected?.id ?? ''}
      selectedLabel={selected?.name}
      placeholder={recipient ? 'Choose a contact' : 'No contact'}
      clearLabel={recipient ? 'Clear recipient' : 'No contact'}
      searchPlaceholder="Search contacts"
      emptyText="No matching contacts"
      search={input}
      onSearchChange={setInput}
      loading={result.isPending || settling}
      loadError={result.error?.message}
      hasMore={Boolean(result.data?.nextCursor)}
      options={options}
      onValueChange={(id) => {
        const contact = options.find((option) => option.value === id);
        change(contact ? { id, name: contact.label } : null);
      }}
    />
  );
}
