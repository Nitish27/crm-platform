import { Input, Label } from '@crm/ui';
import type { DirectoryField } from '@crm/contracts';

export function FieldInput({
  field,
  id,
  value,
  change,
  label,
}: {
  field: DirectoryField;
  id: string;
  value: string;
  change: (value: string) => void;
  label?: string;
}) {
  const options =
    field.type === 'boolean'
      ? ['true', 'false']
      : field.type === 'select'
        ? field.options
        : null;
  return (
    <div className="crm-filter-field">
      <Label htmlFor={id}>{label ?? field.name}</Label>
      {options ? (
        <select
          id={id}
          className="workspace-select"
          value={value}
          onChange={(event) => change(event.target.value)}
        >
          <option value="">No value</option>
          {options.map((item) => (
            <option key={item} value={item}>
              {item === 'true' && field.type === 'boolean'
                ? 'Yes'
                : item === 'false' && field.type === 'boolean'
                  ? 'No'
                  : item}
            </option>
          ))}
        </select>
      ) : (
        <Input
          id={id}
          value={value}
          maxLength={500}
          type={
            field.type === 'number'
              ? 'number'
              : field.type === 'date'
                ? 'date'
                : 'text'
          }
          step={field.type === 'number' ? 'any' : undefined}
          onChange={(event) => change(event.target.value)}
        />
      )}
    </div>
  );
}
