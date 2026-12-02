import { useState } from 'react';
import { Button, Input, Label } from '@crm/ui';
import {
  directorySortSchema,
  type DirectoryField,
  type DirectoryFilters,
  type DirectoryView,
} from '@crm/contracts';
import { OwnerFilter } from '../crm/record-filters';
import { FieldInput } from './field-input';
import { columnLabel, standardColumns } from './directory-columns';

export function DirectoryFiltersPanel({
  fields,
  filters,
  set,
  canTag,
}: {
  fields: DirectoryField[];
  filters: DirectoryFilters;
  set: (filters: DirectoryFilters) => void;
  canTag: boolean;
}) {
  const [tag, setTag] = useState(filters.tag ?? '');
  const [fieldId, chooseField] = useState(filters.fieldId ?? '');
  const [value, setValue] = useState(filters.fieldValue ?? '');
  const field = fields.find((item) => item.id === fieldId);
  const update = (include: boolean) =>
    set({
      q: filters.q,
      sort: filters.sort,
      owner: filters.owner,
      columns: filters.columns,
      ...(include && canTag && tag.trim() ? { tag: tag.trim() } : {}),
      ...(include && field && value.trim()
        ? { fieldId: field.id, fieldValue: value.trim() }
        : {}),
    });
  return (
    <>
      <div className="crm-directory-filters">
        <OwnerFilter
          value={filters.owner}
          change={(owner) => set({ ...filters, owner })}
        />
        <div className="crm-filter-field">
          <Label htmlFor="directory-sort">Sort records</Label>
          <select
            id="directory-sort"
            className="workspace-select"
            value={filters.sort}
            onChange={(event) =>
              set({
                ...filters,
                sort: directorySortSchema.parse(event.target.value),
              })
            }
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name</option>
          </select>
        </div>
      </div>
      <details className="directory-control">
        <summary>More filters</summary>
        <form
          className="directory-actions"
          onSubmit={(event) => {
            event.preventDefault();
            update(true);
          }}
        >
          {canTag && (
            <div className="crm-filter-field">
              <Label htmlFor="directory-tag">Tag</Label>
              <Input
                id="directory-tag"
                value={tag}
                maxLength={40}
                onChange={(event) => setTag(event.target.value)}
              />
            </div>
          )}
          <div className="crm-filter-field">
            <Label htmlFor="directory-field-filter">Custom field</Label>
            <select
              className="workspace-select"
              id="directory-field-filter"
              value={fieldId}
              onChange={(event) => {
                chooseField(event.target.value);
                setValue('');
              }}
            >
              <option value="">Any field</option>
              {fields.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </div>
          {field && (
            <FieldInput
              field={field}
              id="directory-field-filter-value"
              label="Field value"
              value={value}
              change={setValue}
            />
          )}
          <Button type="submit" variant="secondary">
            Apply filters
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              chooseField('');
              setTag('');
              setValue('');
              update(false);
            }}
          >
            Clear filters
          </Button>
        </form>
        {(filters.tag || filters.fieldId) && (
          <p role="status">
            {filters.tag ? `Tag ${filters.tag}. ` : ''}
            {filters.fieldId
              ? `${fields.find((item) => item.id === filters.fieldId)?.name ?? 'Custom field'} equals ${filters.fieldValue}.`
              : ''}
          </p>
        )}
      </details>
    </>
  );
}

export function ColumnsControl({
  fields,
  columns,
  change,
  showOwner,
}: {
  fields: DirectoryField[];
  columns: DirectoryFilters['columns'];
  change: (columns: DirectoryFilters['columns']) => void;
  showOwner: boolean;
}) {
  const options = [
    ...(
      Object.keys(standardColumns) as (keyof typeof standardColumns)[]
    ).filter((name) => showOwner || name !== 'owner'),
    ...fields.map((field) => field.id),
  ];
  return (
    <details className="directory-control">
      <summary>Columns</summary>
      <div className="directory-columns">
        {options.map((key) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={columns.includes(key)}
              onChange={(event) =>
                change(
                  event.target.checked
                    ? [...columns, key]
                    : columns.filter((item) => item !== key),
                )
              }
            />
            {columnLabel(key, fields)}
          </label>
        ))}
      </div>
    </details>
  );
}

export function SavedViewsControl({
  views,
  selected,
  change,
  save,
  update,
  remove,
}: {
  views: DirectoryView[];
  selected: string;
  change: (id: string) => void;
  save: () => void;
  update: () => void;
  remove: () => void;
}) {
  return (
    <div className="directory-actions directory-views">
      <div className="crm-filter-field">
        <Label htmlFor="directory-saved-view">Saved view</Label>
        <select
          id="directory-saved-view"
          className="workspace-select"
          value={selected}
          onChange={(event) => change(event.target.value)}
        >
          <option value="">Current filters</option>
          {views.map((view) => (
            <option key={view.id} value={view.id}>
              {view.name}
            </option>
          ))}
        </select>
      </div>
      <Button
        id="directory-save-view"
        variant="secondary"
        size="sm"
        onClick={save}
      >
        Save view
      </Button>
      {selected && (
        <>
          <Button
            id="directory-update-view"
            size="sm"
            variant="ghost"
            onClick={update}
          >
            Update view
          </Button>
          <Button
            id="directory-delete-view"
            size="sm"
            variant="ghost"
            onClick={remove}
          >
            Delete view
          </Button>
        </>
      )}
    </div>
  );
}
