import type { DirectoryField } from '@crm/contracts';

export const standardColumns = {
  summary: 'Details',
  owner: 'Owner',
  createdAt: 'Created',
} as const;
export function columnLabel(key: string, fields: DirectoryField[]) {
  return (
    standardColumns[key as keyof typeof standardColumns] ??
    fields.find((field) => field.id === key)?.name ??
    ''
  );
}

export function formatCustomValue(
  value: string | number | boolean | undefined,
) {
  return value === undefined
    ? '—'
    : typeof value === 'boolean'
      ? value
        ? 'Yes'
        : 'No'
      : String(value);
}
