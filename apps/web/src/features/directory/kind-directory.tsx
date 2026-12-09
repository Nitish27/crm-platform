import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, StatusMessage } from '@crm/ui';
import {
  DIRECTORY_LABELS,
  MAX_BULK_RECORDS,
  type DirectoryField,
  type DirectoryFilters,
  type DirectoryKind,
  type DirectoryRecord,
} from '@crm/contracts';
import { saveFile } from '../../app/download';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import {
  DirectoryError,
  DirectoryPaging,
  DirectorySearch,
} from '../collaboration/directory-controls';
import { useDirectoryState } from '../collaboration/directory-state';
import { recordPaths } from '../crm/api';
import { useRegionalFormat } from '../settings/use-regional-format';
import {
  exportRecords,
  fieldsOptions,
  recordsOptions,
  viewsOptions,
} from './api';
import { BulkDialog } from './bulk-dialog';
import { CsvImportDialog } from './csv-dialog';
import {
  ColumnsControl,
  DirectoryFiltersPanel,
  SavedViewsControl,
} from './directory-controls';
import { DirectoryTable } from './directory-table';
import { DuplicateDialog } from './duplicate-dialog';
import { FieldDialog, ValuesDialog } from './field-dialogs';
import { ViewDialog } from './view-dialog';

const initialFilters: DirectoryFilters = {
  q: '',
  sort: 'newest',
  columns: ['summary', 'owner', 'createdAt'],
};
type Dialog =
  | { type: 'field'; field?: DirectoryField }
  | { type: 'values' | 'duplicates'; record: DirectoryRecord }
  | {
      type:
        'import' | 'view' | 'update-view' | 'remove-view' | 'assign' | 'tag';
    };

export function KindDirectory({
  context,
  kind,
  initialSearch,
}: {
  context: CollaborationContext;
  kind: DirectoryKind;
  initialSearch: string;
}) {
  const { permissions } = context.access;
  const state = useDirectoryState(initialSearch);
  const format = useRegionalFormat();
  const definitions = useQuery(fieldsOptions(context, kind));
  const views = useQuery(viewsOptions(context, kind));
  const fields =
    definitions.data?.fields.filter((field) => !field.archived) ?? [];
  const [configured, configure] = useState(initialFilters);
  const [selectedViewId, setSelectedViewId] = useState('');
  const [selected, setSelected] = useState(new Map<string, DirectoryRecord>());
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const view = views.data?.views.find(({ id }) => id === selectedViewId);
  const { fieldId, fieldValue, tag, ...base } = configured;
  const hasField = fields.some((field) => field.id === fieldId);
  const canFilterTag = permissions.includes('activities.read');
  const canSeeOwner = permissions.includes('members.read');
  const filters: DirectoryFilters = {
    ...base,
    q: state.search,
    columns: base.columns.filter((column) => canSeeOwner || column !== 'owner'),
    ...(canFilterTag && tag ? { tag } : {}),
    ...(hasField && fieldId && fieldValue ? { fieldId, fieldValue } : {}),
  };
  const result = useQuery(recordsOptions(context, kind, filters, state.cursor));
  const resource = recordPaths[kind];
  const canUpdate = permissions.includes(`${resource}.update`);
  const canAssign =
    canUpdate && canSeeOwner && permissions.includes('crm.assign');
  const canTag = canFilterTag && permissions.includes('activities.write');
  const canImport =
    permissions.includes('directory.import') &&
    permissions.includes(`${resource}.create`);
  const exportAction = useMutation({
    mutationFn: () => exportRecords(context, kind, filters),
  });
  const close = () => setDialog(null);
  const clearSelection = () => setSelected(new Map());
  const setFilters = (input: DirectoryFilters) => {
    configure(input);
    state.first();
    clearSelection();
  };
  const applyView = (id: string) => {
    setSelectedViewId(id);
    const next = views.data?.views.find((item) => item.id === id)?.filters;
    if (!next) return;
    configure(next);
    state.applySearch(next.q);
    clearSelection();
  };
  const select = (records: DirectoryRecord[]) =>
    setSelected((previous) => {
      const next = new Map(previous);
      if (records.every((record) => next.has(record.id))) {
        records.forEach((record) => next.delete(record.id));
      } else {
        records.forEach((record) => {
          if (next.size < MAX_BULK_RECORDS && !next.has(record.id))
            next.set(record.id, record);
        });
      }
      return next;
    });

  return (
    <>
      <DirectorySearch
        id="directory-search-by-kind"
        label={`Search ${DIRECTORY_LABELS[kind].toLowerCase()}`}
        state={{
          ...state,
          submit: () => {
            state.submit();
            clearSelection();
          },
        }}
      />
      <DirectoryFiltersPanel
        key={selectedViewId}
        fields={fields}
        filters={filters}
        set={setFilters}
        canTag={canFilterTag}
      />
      <ColumnsControl
        fields={fields}
        columns={filters.columns}
        change={(columns) => configure((value) => ({ ...value, columns }))}
        showOwner={canSeeOwner}
      />
      {views.isError ? (
        <DirectoryError
          error={views.error}
          retry={() => void views.refetch()}
        />
      ) : (
        <SavedViewsControl
          views={views.data?.views ?? []}
          selected={view?.id ?? ''}
          change={applyView}
          save={() => setDialog({ type: 'view' })}
          update={() => setDialog({ type: 'update-view' })}
          remove={() => setDialog({ type: 'remove-view' })}
        />
      )}
      {definitions.isError && (
        <DirectoryError
          error={definitions.error}
          retry={() => void definitions.refetch()}
        />
      )}
      {permissions.includes('directory.configure') && definitions.data && (
        <details className="directory-control">
          <summary>Manage custom fields</summary>
          <div className="directory-actions">
            <Button
              id="directory-add-field"
              size="sm"
              variant="secondary"
              onClick={() => setDialog({ type: 'field' })}
            >
              Add field
            </Button>
            {definitions.data.fields.map((field) => (
              <Button
                key={field.id}
                id={'field-edit-' + field.id}
                size="sm"
                variant="ghost"
                onClick={() => setDialog({ type: 'field', field })}
              >
                Edit {field.name}
                {field.archived ? ' (archived)' : ''}
              </Button>
            ))}
          </div>
        </details>
      )}
      <div className="directory-actions">
        {canImport && (
          <Button
            id="directory-import"
            size="sm"
            variant="secondary"
            onClick={() => setDialog({ type: 'import' })}
          >
            Import CSV
          </Button>
        )}
        {permissions.includes('directory.export') && (
          <Button
            size="sm"
            variant="secondary"
            disabled={exportAction.isPending}
            onClick={() =>
              exportAction.mutate(undefined, {
                onSuccess: (blob) => saveFile(blob, kind + '-records.csv'),
              })
            }
          >
            Export CSV
          </Button>
        )}
      </div>
      <AuthFeedback error={exportAction.error} />
      {selected.size > 0 && (
        <div
          className="directory-actions"
          role="region"
          aria-label="Selected records"
        >
          <span role="status">
            {selected.size} selected
            {selected.size === MAX_BULK_RECORDS ? ' (maximum)' : ''}
          </span>
          {canTag && (
            <Button
              id="directory-bulk-tag"
              size="sm"
              variant="secondary"
              onClick={() => setDialog({ type: 'tag' })}
            >
              Tag selected
            </Button>
          )}
          {canAssign && (
            <Button
              id="directory-bulk-assign"
              size="sm"
              variant="secondary"
              disabled={[...selected.values()].some((record) => record.locked)}
              onClick={() => setDialog({ type: 'assign' })}
            >
              Assign selected
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={clearSelection}>
            Clear selection
          </Button>
        </div>
      )}
      {result.isPending ? (
        <PageSkeleton />
      ) : result.isError ? (
        <DirectoryError
          error={result.error}
          retry={() => (state.cursor ? state.first() : void result.refetch())}
        />
      ) : (
        <>
          <p className="workspace-result-count" role="status">
            {result.data.total} {result.data.total === 1 ? 'record' : 'records'}
          </p>
          {result.data.records.length > 0 ? (
            <DirectoryTable
              records={result.data.records}
              fields={fields}
              columns={filters.columns}
              selected={selected}
              selectable={canTag || canAssign}
              toggle={(record) => select([record])}
              togglePage={select}
              changeValues={
                canUpdate
                  ? (record) => setDialog({ type: 'values', record })
                  : undefined
              }
              review={(record) => setDialog({ type: 'duplicates', record })}
              displayTime={format.date}
            />
          ) : (
            <StatusMessage title="No matching records">
              Change your filters or add records in the {DIRECTORY_LABELS[kind]}{' '}
              area.
            </StatusMessage>
          )}
          {(result.data.nextCursor || state.page > 1) && (
            <DirectoryPaging
              state={state}
              nextCursor={result.data.nextCursor}
              label={DIRECTORY_LABELS[kind]}
            />
          )}
        </>
      )}
      {dialog?.type === 'field' && (
        <FieldDialog
          context={context}
          kind={kind}
          field={dialog.field}
          close={close}
        />
      )}
      {dialog?.type === 'values' && (
        <ValuesDialog
          context={context}
          record={dialog.record}
          fields={fields}
          close={close}
          returnFocus={'directory-values-' + dialog.record.id}
        />
      )}
      {dialog?.type === 'duplicates' && (
        <DuplicateDialog
          context={context}
          record={dialog.record}
          close={close}
        />
      )}
      {dialog?.type === 'import' && (
        <CsvImportDialog context={context} kind={kind} close={close} />
      )}
      {dialog?.type === 'view' && (
        <ViewDialog
          context={context}
          kind={kind}
          filters={filters}
          close={close}
        />
      )}
      {(dialog?.type === 'update-view' || dialog?.type === 'remove-view') &&
        view && (
          <ViewDialog
            context={context}
            kind={kind}
            filters={filters}
            view={view}
            remove={dialog.type === 'remove-view'}
            close={close}
          />
        )}
      {(dialog?.type === 'tag' || dialog?.type === 'assign') && (
        <BulkDialog
          context={context}
          kind={kind}
          actionType={dialog.type}
          records={[...selected.values()]}
          close={close}
          applied={() => {
            clearSelection();
            close();
          }}
        />
      )}
    </>
  );
}
