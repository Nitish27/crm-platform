import { useDeferredValue, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Input, Label } from '@crm/ui';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { membersOptions } from '../collaboration/queries';
import { leadsOptions } from '../crm/queries';

type PickerProps = {
  context: CollaborationContext;
  id: string;
  value: string;
  onChange: (id: string) => void;
};

export function WorkflowLeadPicker(props: PickerProps) {
  const [search, setSearch] = useState('');
  const leads = useQuery(
    leadsOptions(props.context, useDeferredValue(search.trim())),
  );
  return (
    <RecordPicker
      {...props}
      label="Lead"
      search={search}
      setSearch={setSearch}
      options={
        leads.data?.leads
          .filter((lead) => lead.status !== 'CONVERTED')
          .map((lead) => ({
            id: lead.id,
            label: [lead.firstName, lead.lastName, lead.companyName]
              .filter(Boolean)
              .join(' · '),
          })) ?? []
      }
      message={leads.isPending ? 'Loading leads…' : leads.error?.message}
    />
  );
}

export function WorkflowMemberPicker(props: PickerProps) {
  const [search, setSearch] = useState('');
  const members = useQuery(
    membersOptions(props.context, useDeferredValue(search.trim())),
  );
  return (
    <RecordPicker
      {...props}
      label="Assign to"
      search={search}
      setSearch={setSearch}
      options={
        members.data?.members.map((member) => ({
          id: member.id,
          label: member.user.name,
        })) ?? []
      }
      message={members.isPending ? 'Loading members…' : members.error?.message}
    />
  );
}

function RecordPicker({
  id,
  label,
  value,
  onChange,
  search,
  setSearch,
  options,
  message,
}: Omit<PickerProps, 'context'> & {
  label: string;
  search: string;
  setSearch: (value: string) => void;
  options: { id: string; label: string }[];
  message?: string | undefined;
}) {
  return (
    <div className="workflow-picker">
      <div className="workflow-field">
        <Label htmlFor={id + '-search'}>
          {label === 'Lead' ? 'Search leads' : 'Search members'}
        </Label>
        <Input
          id={id + '-search'}
          type="search"
          value={search}
          maxLength={100}
          onChange={(event) => setSearch(event.currentTarget.value)}
        />
      </div>
      <div className="workflow-field">
        <Label htmlFor={id}>{label}</Label>
        <select
          id={id}
          className="ui-input"
          required
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
        >
          <option value="">Choose an option</option>
          {value && !options.some((option) => option.id === value) && (
            <option value={value}>Current selection</option>
          )}
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
