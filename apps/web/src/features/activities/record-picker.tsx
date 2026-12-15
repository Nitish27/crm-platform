import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ComboboxField } from '@crm/ui';
import type { ActivityRecord, DirectoryRecord } from '@crm/contracts';
import { useSearchInput } from '../../app/use-search-input';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { searchOptions } from '../directory/api';
import { recordKinds } from '../directory/record-kinds';

/** Finds one lead, contact, company or deal by name. */
export function RecordPicker({
  context,
  id = 'activity-record',
  error,
  onChange,
}: {
  context: CollaborationContext;
  id?: string;
  error?: string | undefined;
  onChange: (record: ActivityRecord | null) => void;
}) {
  const { input, setInput, search, settling } = useSearchInput();
  const [selected, setSelected] = useState<DirectoryRecord | null>(null);
  const result = useQuery(searchOptions(context, search));
  const records = result.data?.records ?? [];
  return (
    <ComboboxField
      id={id}
      label="Record"
      error={error}
      value={selected?.id ?? ''}
      selectedLabel={selected?.name}
      placeholder="Choose a lead, contact, company or deal"
      searchPlaceholder="Search records"
      emptyText={input.trim() ? 'No matching records' : 'Type a name to search'}
      options={records.map(({ id, kind, name }) => ({
        value: id,
        label: name,
        description: recordKinds[kind].title,
      }))}
      search={input}
      onSearchChange={setInput}
      loading={Boolean(input.trim()) && (settling || result.isPending)}
      loadError={result.error?.message}
      onValueChange={(id) => {
        const record = records.find((entry) => entry.id === id) ?? null;
        setSelected(record);
        onChange(record && { kind: record.kind, id: record.id });
      }}
    />
  );
}
