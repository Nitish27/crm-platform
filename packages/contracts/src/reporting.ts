import { z } from 'zod';
import { crmRevisionInputSchema } from './crm';
import type { PermissionKey } from './authorization';

export const REPORT_KINDS = [
  'LEAD_SOURCE',
  'LEAD_CONVERSION',
  'TEAM_DEALS',
  'ACTIVITY',
] as const;
export const REPORT_LABELS = {
  LEAD_SOURCE: 'Lead sources',
  LEAD_CONVERSION: 'Lead conversion',
  TEAM_DEALS: 'Team deal outcomes',
  ACTIVITY: 'Workspace activity',
} as const;
export const REPORT_DAY_OPTIONS = [7, 30, 90] as const;
export const REPORT_SCHEDULES = ['NONE', 'DAILY', 'WEEKLY'] as const;
export const reportFilterSchema = z.strictObject({
  kind: z.enum(REPORT_KINDS),
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]),
});
export const reportInputSchema = reportFilterSchema.extend({
  name: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[^\p{Cc}]+$/u),
  pinned: z.boolean(),
  schedule: z.enum(REPORT_SCHEDULES),
});
export const reportUpdateSchema = reportInputSchema.extend(
  crmRevisionInputSchema.shape,
);
const savedReportSchema = reportUpdateSchema.extend({
  id: z.uuid(),
  nextRunAt: z.iso.datetime().nullable(),
  lastRunAt: z.iso.datetime().nullable(),
});
export const savedReportResultSchema = z.strictObject({
  report: savedReportSchema,
});
export const savedReportListSchema = z.strictObject({
  reports: z.array(savedReportSchema),
});
export const reportResultSchema = reportFilterSchema.extend({
  from: z.iso.date(),
  through: z.iso.date(),
  generatedAt: z.iso.datetime(),
  dimension: z.string(),
  metrics: z.array(z.string()),
  rows: z.array(
    z.strictObject({
      label: z.string(),
      values: z.array(z.number().int().nonnegative()),
    }),
  ),
  truncated: z.boolean(),
});
export const reportSnapshotSchema = z.strictObject({
  snapshot: reportResultSchema.nullable(),
});
export const MAX_REPORT_QUESTION_LENGTH = 300;
export const aiReportInputSchema = z.strictObject({
  query: z
    .string()
    .trim()
    .min(1)
    .max(MAX_REPORT_QUESTION_LENGTH)
    .regex(/^[^\p{Cc}]+$/u),
});
export const aiReportAccessSchema = z.strictObject({ available: z.boolean() });
export const aiReportDraftSchema = z.strictObject({
  name: reportInputSchema.shape.name,
  result: reportResultSchema,
});
export type ReportFilter = z.infer<typeof reportFilterSchema>;
export type ReportInput = z.infer<typeof reportInputSchema>;
export type ReportUpdate = z.infer<typeof reportUpdateSchema>;
export type SavedReport = z.infer<typeof savedReportSchema>;
export type ReportResult = z.infer<typeof reportResultSchema>;
export type AiReportDraft = z.infer<typeof aiReportDraftSchema>;
export const REPORT_SOURCE_GRANTS: Record<
  ReportFilter['kind'],
  readonly PermissionKey[]
> = {
  LEAD_SOURCE: ['leads.read'],
  LEAD_CONVERSION: ['leads.read'],
  TEAM_DEALS: ['deals.read', 'pipelines.read', 'teams.read'],
  ACTIVITY: [
    'activities.read',
    'leads.read',
    'companies.read',
    'contacts.read',
    'deals.read',
    'pipelines.read',
  ],
};
export function canReadReport(
  permissions: readonly PermissionKey[],
  kind: ReportFilter['kind'],
) {
  return (
    permissions.includes('reports.read') &&
    REPORT_SOURCE_GRANTS[kind].every((grant) => permissions.includes(grant))
  );
}
