import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, DialogClose, Input, Label } from '@crm/ui';
import {
  directoryFieldInputSchema,
  directoryFieldUpdateSchema,
  directoryValuesInputSchema,
  fieldTypeSchema,
  type DirectoryField,
  type DirectoryFieldInput,
  type DirectoryFieldUpdate,
  type DirectoryKind,
  type DirectoryRecord,
} from '@crm/contracts';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from '../crm/crm-dialog';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { addField, updateField, updateValues } from './api';
import { FieldInput } from './field-input';

export function FieldDialog({
  context,
  kind,
  field,
  close,
}: {
  context: CollaborationContext;
  kind: DirectoryKind;
  field?: DirectoryField | undefined;
  close: () => void;
}) {
  const [original] = useState(field);
  const [name, setName] = useState(field?.name ?? '');
  const [type, setType] = useState<DirectoryField['type']>(
    field?.type ?? 'text',
  );
  const [choices, setChoices] = useState('');
  const [archived, setArchived] = useState(Boolean(field?.archived));
  const [validation, setValidation] = useState('');
  const client = useQueryClient();
  const action = useMutation({
    mutationFn: (input: DirectoryFieldInput | DirectoryFieldUpdate) =>
      'kind' in input
        ? addField(context, input)
        : updateField(context, original!.id, input),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: () => refreshCrm(client, context),
  });
  return (
    <CrmDialog
      title={original ? 'Edit field' : 'Add field'}
      description={
        original
          ? 'Rename, archive, or restore this field. Saved values are retained.'
          : 'Add a typed field to this record type.'
      }
      pending={action.isPending}
      close={close}
      returnFocus={
        original ? 'field-edit-' + original.id : 'directory-add-field'
      }
    >
      <form
        className="auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          const parsed = original
            ? directoryFieldUpdateSchema.safeParse({
                name,
                archived,
                revision: original.revision,
              })
            : directoryFieldInputSchema.safeParse({
                kind,
                name,
                type,
                options:
                  type === 'select'
                    ? choices
                        .split('\n')
                        .map((item) => item.trim())
                        .filter(Boolean)
                    : [],
              });
          if (!parsed.success) {
            setValidation(
              parsed.error.issues[0]?.message ?? 'Check the field values.',
            );
            return;
          }
          setValidation('');
          action.mutate(parsed.data, { onSuccess: close });
        }}
      >
        <div className="crm-filter-field">
          <Label htmlFor="field-name">Field name</Label>
          <Input
            id="field-name"
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        {original ? (
          <label>
            <input
              type="checkbox"
              checked={archived}
              onChange={(event) => setArchived(event.target.checked)}
            />{' '}
            Archived
          </label>
        ) : (
          <>
            <div className="crm-filter-field">
              <Label htmlFor="field-type">Field type</Label>
              <select
                id="field-type"
                className="workspace-select"
                value={type}
                onChange={(event) =>
                  setType(fieldTypeSchema.parse(event.target.value))
                }
              >
                {fieldTypeSchema.options.map((option) => (
                  <option key={option} value={option}>
                    {option[0]?.toUpperCase() + option.slice(1)}
                  </option>
                ))}
              </select>
            </div>
            {type === 'select' && (
              <div className="crm-filter-field">
                <Label htmlFor="field-choices">Choices (one per line)</Label>
                <textarea
                  id="field-choices"
                  className="ui-input activity-textarea"
                  maxLength={1620}
                  value={choices}
                  onChange={(event) => setChoices(event.target.value)}
                />
              </div>
            )}
          </>
        )}
        {validation && <p role="alert">{validation}</p>}
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={action.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={action.isPending}>
            {action.isPending ? 'Saving…' : 'Save field'}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

export function ValuesDialog({
  context,
  record,
  fields,
  close,
  returnFocus,
}: {
  context: CollaborationContext;
  record: DirectoryRecord;
  fields: DirectoryField[];
  close: () => void;
  returnFocus: string;
}) {
  const [original] = useState(record);
  const [valueFields] = useState(fields);
  const [values, setValues] = useState(() =>
    Object.fromEntries(
      valueFields.map((field) => [
        field.id,
        String(record.values[field.id] ?? ''),
      ]),
    ),
  );
  const [validation, setValidation] = useState('');
  const client = useQueryClient();
  const action = useMutation({
    mutationFn: (input: Parameters<typeof updateValues>[1]) =>
      updateValues(context, input),
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => refreshAfterConflict(client, context, error),
  });
  return (
    <CrmDialog
      title="Edit custom fields"
      description={`Update custom fields for ${original.name}.`}
      close={close}
      pending={action.isPending}
      returnFocus={returnFocus}
    >
      <form
        className="auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          const changed = valueFields.flatMap((field) => {
            const text = values[field.id]?.trim() ?? '';
            if (text === String(original.values[field.id] ?? '')) return [];
            const value = !text
              ? null
              : field.type === 'number'
                ? Number(text)
                : field.type === 'boolean'
                  ? text === 'true'
                  : text;
            return [[field.id, value] as const];
          });
          const parsed = directoryValuesInputSchema.safeParse({
            id: original.id,
            kind: original.kind,
            revision: original.revision,
            values: Object.fromEntries(changed),
          });
          if (!parsed.success) {
            setValidation(
              parsed.error.issues[0]?.message ?? 'Check the custom values.',
            );
            return;
          }
          setValidation('');
          action.mutate(parsed.data, { onSuccess: close });
        }}
      >
        {valueFields.map((field) => (
          <FieldInput
            key={field.id}
            field={field}
            id={'custom-value-' + field.id}
            value={values[field.id] ?? ''}
            change={(value) =>
              setValues((previous) => ({ ...previous, [field.id]: value }))
            }
          />
        ))}
        {validation && <p role="alert">{validation}</p>}
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={action.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={action.isPending}>
            {action.isPending ? 'Saving…' : 'Save custom fields'}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}
