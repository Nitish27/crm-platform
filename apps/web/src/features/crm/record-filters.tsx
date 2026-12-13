import { SelectField } from '@crm/ui';
import { crmOwnerFilterSchema, type CrmOwnerFilter } from '@crm/contracts';

export function OwnerFilter({
  value,
  change,
}: {
  value: CrmOwnerFilter | undefined;
  change: (value: CrmOwnerFilter | undefined) => void;
}) {
  return (
    <SelectField
      label="Owner"
      id="crm-owner-filter"
      value={value ?? ''}
      onChange={(event) => {
        const option = crmOwnerFilterSchema.safeParse(event.target.value);
        change(option.success ? option.data : undefined);
      }}
    >
      <option value="">All owners</option>
      <option value="mine">Owned by me</option>
      <option value="unassigned">Unassigned</option>
    </SelectField>
  );
}
