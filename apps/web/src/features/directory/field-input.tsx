import { DateField, SelectField, TextField } from '@crm/ui';
import type { DirectoryField } from '@crm/contracts';

export function FieldInput({
  field,
  id,
  value,
  change,
  label = field.name,
}: {
  field: DirectoryField;
  id: string;
  value: string;
  change: (value: string) => void;
  label?: string;
}) {
  const shared = { id, label, value };
  if (field.type === 'boolean' || field.type === 'select')
    return (
      <SelectField
        {...shared}
        placeholder="No value"
        options={
          field.type === 'boolean'
            ? [
                { value: 'true', label: 'Yes' },
                { value: 'false', label: 'No' },
              ]
            : field.options.map((item) => ({ value: item, label: item }))
        }
        onValueChange={change}
      />
    );
  if (field.type === 'date')
    return (
      <DateField {...shared} onChange={(event) => change(event.target.value)} />
    );
  return (
    <TextField
      {...shared}
      maxLength={500}
      type={field.type === 'number' ? 'number' : 'text'}
      step={field.type === 'number' ? 'any' : undefined}
      onChange={(event) => change(event.target.value)}
    />
  );
}
