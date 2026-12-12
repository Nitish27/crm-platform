import { useQuery } from '@tanstack/react-query';
import { ComboboxField } from '@crm/ui';
import { useSearchInput } from '../../app/use-search-input';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { companiesOptions } from './queries';

export type CompanyChoice = { id: string; name: string };

export function CompanyPicker({
  context,
  selected,
  onChange,
}: {
  context: CollaborationContext;
  selected: CompanyChoice | null;
  onChange: (value: CompanyChoice | null) => void;
}) {
  const { input, setInput, search, settling } = useSearchInput();
  const result = useQuery(companiesOptions(context, search));
  const companies = result.data?.companies ?? [];
  return (
    <ComboboxField
      id="crm-company"
      label="Company"
      optional
      value={selected?.id ?? ''}
      selectedLabel={selected?.name}
      placeholder="No company"
      clearLabel="No company"
      searchPlaceholder="Search companies"
      emptyText="No companies found"
      search={input}
      onSearchChange={setInput}
      loading={result.isPending || settling}
      loadError={result.error?.message}
      hasMore={Boolean(result.data?.nextCursor)}
      options={companies.map(({ id, name }) => ({ value: id, label: name }))}
      onValueChange={(id) => {
        const company = companies.find((item) => item.id === id);
        onChange(company ? { id: company.id, name: company.name } : null);
      }}
    />
  );
}
