import { queryOptions } from '@tanstack/react-query';
import {
  aiReportAccessSchema,
  aiReportDraftSchema,
  reportResultSchema,
  reportSnapshotSchema,
  savedReportListSchema,
  savedReportResultSchema,
  successSchema,
  type ReportFilter,
  type ReportInput,
  type SavedReport,
} from '@crm/contracts';
import { authenticatedMutation, readApi, readBlobApi } from '../auth/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmReadKey } from '../crm/queries';

const root = (context: CollaborationContext) =>
  `organizations/${encodeURIComponent(context.organizationId)}/reports`;
const reportPath = (context: CollaborationContext, id: string) =>
  root(context) + '/' + encodeURIComponent(id);
const key = (context: CollaborationContext) => [
  ...crmReadKey(context),
  [...context.access.permissions].sort().join(','),
];
export const reportsOptions = (context: CollaborationContext) =>
  queryOptions({
    queryKey: [...key(context), 'reports'],
    queryFn: ({ signal }) =>
      readApi(root(context), savedReportListSchema, signal),
    retry: false,
  });
export const aiReportAccessOptions = (context: CollaborationContext) =>
  queryOptions({
    queryKey: [...key(context), 'ai-report-access'],
    queryFn: ({ signal }) =>
      readApi(root(context) + '/generate/access', aiReportAccessSchema, signal),
    retry: false,
  });
export const generateReport = (context: CollaborationContext, query: string) =>
  authenticatedMutation(
    root(context) + '/generate',
    { query },
    aiReportDraftSchema,
  );

export const reportPreviewOptions = (
  context: CollaborationContext,
  filter: ReportFilter,
) =>
  queryOptions({
    queryKey: [...key(context), 'report-preview', filter.kind, filter.days],
    queryFn: ({ signal }) =>
      readApi(
        root(context) +
          '/preview?' +
          new URLSearchParams({ kind: filter.kind, days: String(filter.days) }),
        reportResultSchema,
        signal,
      ),
    retry: false,
  });
export const reportOptions = (context: CollaborationContext, id: string) =>
  queryOptions({
    queryKey: [...key(context), 'report-result', id],
    queryFn: ({ signal }) =>
      readApi(reportPath(context, id) + '/result', reportResultSchema, signal),
    retry: false,
  });
export const snapshotOptions = (context: CollaborationContext, id: string) =>
  queryOptions({
    queryKey: [...key(context), 'report-snapshot', id],
    queryFn: ({ signal }) =>
      readApi(
        reportPath(context, id) + '/snapshot',
        reportSnapshotSchema,
        signal,
      ),
    retry: false,
  });
export const saveReport = (
  context: CollaborationContext,
  input: ReportInput,
  previous?: SavedReport,
) =>
  previous
    ? authenticatedMutation(
        reportPath(context, previous.id),
        { ...input, revision: previous.revision },
        savedReportResultSchema,
        'PATCH',
      )
    : authenticatedMutation(root(context), input, savedReportResultSchema);
export const deleteReport = (
  context: CollaborationContext,
  report: SavedReport,
) =>
  authenticatedMutation(
    reportPath(context, report.id),
    { revision: report.revision },
    successSchema,
    'DELETE',
  );
export const downloadReport = (
  context: CollaborationContext,
  id: string,
  snapshot: boolean,
) =>
  readBlobApi(
    reportPath(context, id) + '/csv' + (snapshot ? '?view=snapshot' : ''),
    'text/csv',
  );
