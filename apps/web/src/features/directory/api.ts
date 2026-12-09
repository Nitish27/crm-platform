import { queryOptions } from '@tanstack/react-query';
import {
  directoryBulkResultSchema,
  directoryFieldResultSchema,
  directoryFieldsSchema,
  directoryImportResultSchema,
  directoryPageSchema,
  directoryResultSchema,
  directoryResultsSchema,
  directoryViewResultSchema,
  directoryViewsSchema,
  naturalSearchAccessSchema,
  naturalSearchResultsSchema,
  successSchema,
  type DirectoryBulk,
  type DirectoryFieldInput,
  type DirectoryFieldUpdate,
  type DirectoryFilters,
  type DirectoryImport,
  type DirectoryKind,
  type DirectoryMerge,
  type DirectoryValuesInput,
  type DirectoryViewInput,
  type DirectoryViewUpdate,
} from '@crm/contracts';
import { authenticatedMutation, readApi, readBlobApi } from '../auth/api';
import type { Scope } from '../collaboration/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmReadKey } from '../crm/queries';

const path = (scope: Scope, tail: string) =>
  `organizations/${encodeURIComponent(scope.organizationId)}/directory/${tail}`;
const key = (scope: CollaborationContext) =>
  [
    ...crmReadKey(scope),
    'directory',
    [...scope.access.permissions].sort(),
  ] as const;
const kindPath = (endpoint: string, kind: DirectoryKind, id?: string) =>
  endpoint + '?' + new URLSearchParams({ kind, ...(id ? { id } : {}) });
function filtersPath(
  endpoint: string,
  kind: DirectoryKind,
  filters: DirectoryFilters,
  cursor?: string,
) {
  const params = new URLSearchParams({
    kind,
    q: filters.q,
    sort: filters.sort,
    limit: '20',
  });
  if (filters.owner) params.set('owner', filters.owner);
  if (filters.tag) params.set('tag', filters.tag);
  if (filters.fieldId && filters.fieldValue) {
    params.set('fieldId', filters.fieldId);
    params.set('fieldValue', filters.fieldValue);
  }
  if (cursor) params.set('cursor', cursor);
  return endpoint + '?' + params;
}

export const fieldsOptions = (
  scope: CollaborationContext,
  kind: DirectoryKind,
) =>
  queryOptions({
    queryKey: [...key(scope), 'fields', kind],
    queryFn: ({ signal }) =>
      readApi(
        path(scope, kindPath('fields', kind)),
        directoryFieldsSchema,
        signal,
      ),
    retry: false,
  });
export const viewsOptions = (
  scope: CollaborationContext,
  kind: DirectoryKind,
) =>
  queryOptions({
    queryKey: [...key(scope), 'views', kind],
    queryFn: ({ signal }) =>
      readApi(
        path(scope, kindPath('views', kind)),
        directoryViewsSchema,
        signal,
      ),
    retry: false,
  });
export const recordsOptions = (
  scope: CollaborationContext,
  kind: DirectoryKind,
  filters: DirectoryFilters,
  cursor?: string,
) =>
  queryOptions({
    queryKey: [
      ...key(scope),
      'records',
      kind,
      filtersPath('records', kind, filters, cursor),
    ],
    queryFn: ({ signal }) =>
      readApi(
        path(scope, filtersPath('records', kind, filters, cursor)),
        directoryPageSchema,
        signal,
      ),
    retry: false,
  });
export const searchOptions = (scope: CollaborationContext, q: string) =>
  queryOptions({
    queryKey: [...key(scope), 'search', q],
    queryFn: ({ signal }) =>
      readApi(
        path(scope, 'search?' + new URLSearchParams({ q })),
        directoryResultsSchema,
        signal,
      ),
    enabled: Boolean(q),
    retry: false,
  });
export const naturalSearchAccessOptions = (scope: CollaborationContext) =>
  queryOptions({
    queryKey: [...key(scope), 'natural-search-access'],
    queryFn: ({ signal }) =>
      readApi(
        path(scope, 'natural-search/access'),
        naturalSearchAccessSchema,
        signal,
      ),
    retry: false,
  });
export const searchInPlainLanguage = (scope: Scope, query: string) =>
  authenticatedMutation(
    path(scope, 'natural-search'),
    { query },
    naturalSearchResultsSchema,
  );
export const recordOptions = (
  scope: CollaborationContext,
  kind: DirectoryKind,
  id: string,
) =>
  queryOptions({
    queryKey: [...key(scope), 'record', kind, id],
    queryFn: ({ signal }) =>
      readApi(
        path(scope, kindPath('record', kind, id)),
        directoryResultSchema,
        signal,
      ),
    retry: false,
  });
export const duplicateOptions = (
  scope: CollaborationContext,
  kind: DirectoryKind,
  id: string,
) =>
  queryOptions({
    queryKey: [...key(scope), 'duplicates', kind, id],
    queryFn: ({ signal }) =>
      readApi(
        path(scope, kindPath('duplicates', kind, id)),
        directoryResultsSchema,
        signal,
      ),
    retry: false,
  });
export const addField = (scope: Scope, input: DirectoryFieldInput) =>
  authenticatedMutation(
    path(scope, 'fields'),
    input,
    directoryFieldResultSchema,
  );
export const updateField = (
  scope: Scope,
  id: string,
  input: DirectoryFieldUpdate,
) =>
  authenticatedMutation(
    path(scope, 'fields/' + encodeURIComponent(id)),
    input,
    directoryFieldResultSchema,
    'PATCH',
  );
export const updateValues = (scope: Scope, input: DirectoryValuesInput) =>
  authenticatedMutation(
    path(scope, 'values'),
    input,
    directoryResultSchema,
    'PATCH',
  );
export const addView = (scope: Scope, input: DirectoryViewInput) =>
  authenticatedMutation(path(scope, 'views'), input, directoryViewResultSchema);
export const updateView = (
  scope: Scope,
  id: string,
  input: DirectoryViewUpdate,
) =>
  authenticatedMutation(
    path(scope, 'views/' + encodeURIComponent(id)),
    input,
    directoryViewResultSchema,
    'PATCH',
  );
export const deleteView = (scope: Scope, id: string, revision: number) =>
  authenticatedMutation(
    path(scope, 'views/' + encodeURIComponent(id)),
    { revision },
    successSchema,
    'DELETE',
  );
export const bulkUpdate = (scope: Scope, input: DirectoryBulk) =>
  authenticatedMutation(path(scope, 'bulk'), input, directoryBulkResultSchema);
export const mergeRecords = (scope: Scope, input: DirectoryMerge) =>
  authenticatedMutation(path(scope, 'merge'), input, directoryResultSchema);
export const importRecords = (scope: Scope, input: DirectoryImport) =>
  authenticatedMutation(
    path(scope, 'import'),
    input,
    directoryImportResultSchema,
  );
export const exportRecords = (
  scope: Scope,
  kind: DirectoryKind,
  filters: DirectoryFilters,
) => readBlobApi(path(scope, filtersPath('export', kind, filters)), 'text/csv');
