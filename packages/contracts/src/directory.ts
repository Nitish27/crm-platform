import { z } from 'zod';
import { activityRecordKindSchema } from './activities';
import {
  crmOwnerFilterSchema,
  crmRecordSummarySchema,
  crmRevisionInputSchema,
} from './crm';
import { organizationDirectoryQuerySchema } from './organizations';

export const DIRECTORY_KINDS = activityRecordKindSchema.options;
export const DIRECTORY_LABELS = {
  lead: 'Leads',
  contact: 'Contacts',
  company: 'Companies',
  deal: 'Deals',
} as const;
export const directoryKindSchema = activityRecordKindSchema;
export const directoryKindQuerySchema = z.strictObject({
  kind: directoryKindSchema,
});
export const fieldTypeSchema = z.enum([
  'text',
  'number',
  'date',
  'boolean',
  'select',
]);
export const MAX_DIRECTORY_FIELDS = 24;
export const MAX_SAVED_VIEWS = 24;
export const MAX_BULK_RECORDS = 50;
export const MAX_CSV_CHARACTERS = 24000;
export const MAX_CSV_IMPORT_ROWS = 100;
export const MAX_CSV_EXPORT_ROWS = 500;
export const directorySortSchema = z.enum(['newest', 'oldest', 'name']);
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\p{Cc}]+$/u);
const fieldText = text(500);
const tag = text(40);
const name = text(80);
const column = z.union([z.enum(['summary', 'owner', 'createdAt']), z.uuid()]);
const primitive = z.union([
  fieldText,
  z.number().min(-1e12).max(1e12),
  z.boolean(),
]);
export const directoryFieldValuesSchema = z.record(z.uuid(), primitive);
const mutableValues = z
  .record(z.uuid(), primitive.nullable())
  .refine((fields) => Object.keys(fields).length <= MAX_DIRECTORY_FIELDS);
const filterFields = {
  q: organizationDirectoryQuerySchema.shape.q,
  sort: directorySortSchema.default('newest'),
  owner: crmOwnerFilterSchema.optional(),
  tag: tag.optional(),
  fieldId: z.uuid().optional(),
  fieldValue: fieldText.optional(),
};
const pairedField = (value: {
  fieldId?: string | undefined;
  fieldValue?: string | undefined;
}) => Boolean(value.fieldId) === Boolean(value.fieldValue);
export const directoryQuerySchema = organizationDirectoryQuerySchema
  .extend({
    ...filterFields,
    kind: directoryKindSchema,
  })
  .refine(pairedField, {
    path: ['fieldValue'],
    message: 'Choose a field and value together.',
  });
export const directorySearchSchema = z.strictObject({ q: text(100) });
export const directoryDuplicateQuerySchema = directoryKindQuerySchema.extend({
  id: z.uuid(),
});
export const directoryFiltersSchema = z
  .strictObject({
    ...filterFields,
    columns: z
      .array(column)
      .max(MAX_DIRECTORY_FIELDS + 3)
      .default(['summary', 'owner', 'createdAt']),
  })
  .refine(pairedField, {
    path: ['fieldValue'],
    message: 'Choose a field and value together.',
  });
const fieldInput = z.strictObject({
  kind: directoryKindSchema,
  name,
  type: fieldTypeSchema,
  options: z.array(text(80)).max(20).default([]),
});
export const directoryFieldInputSchema = fieldInput.refine(
  (field) =>
    field.type === 'select'
      ? field.options.length > 0 &&
        new Set(field.options.map((option) => option.toLowerCase())).size ===
          field.options.length
      : !field.options.length,
  { path: ['options'], message: 'Select fields need unique choices.' },
);
export const directoryFieldUpdateSchema = crmRevisionInputSchema.extend({
  name,
  archived: z.boolean(),
});
export const directoryFieldSchema = fieldInput.extend({
  id: z.uuid(),
  revision: crmRevisionInputSchema.shape.revision,
  archived: z.boolean(),
});
export const directoryFieldsSchema = z.strictObject({
  fields: z.array(directoryFieldSchema),
});
export const directoryFieldResultSchema = z.strictObject({
  field: directoryFieldSchema,
});
export const directoryValuesInputSchema = directoryKindQuerySchema.extend({
  id: z.uuid(),
  ...crmRevisionInputSchema.shape,
  values: mutableValues,
});
const viewFields = directoryKindQuerySchema.extend({
  name,
  filters: directoryFiltersSchema,
});
export const directoryViewInputSchema = viewFields;
export const directoryViewUpdateSchema = viewFields
  .omit({ kind: true })
  .extend(crmRevisionInputSchema.shape);
export const directoryViewSchema = viewFields.extend({
  id: z.uuid(),
  ...crmRevisionInputSchema.shape,
});
export const directoryViewResultSchema = z.strictObject({
  view: directoryViewSchema,
});
export const directoryViewsSchema = z.strictObject({
  views: z.array(directoryViewSchema),
});
const selection = crmRevisionInputSchema.extend({ id: z.uuid() });
const selectionFields = {
  kind: directoryKindSchema,
  records: z
    .array(selection)
    .min(1)
    .max(MAX_BULK_RECORDS)
    .refine(
      (records) => new Set(records.map(({ id }) => id)).size === records.length,
    ),
};
export const directoryBulkSchema = z.discriminatedUnion('action', [
  z.strictObject({
    ...selectionFields,
    action: z.literal('assign'),
    ownerMembershipId: z.uuid().nullable(),
  }),
  z.strictObject({ ...selectionFields, action: z.literal('tag'), title: tag }),
]);
export const directoryBulkResultSchema = z.strictObject({
  changed: z.number().int().nonnegative(),
});
export const directoryMergeSchema = directoryKindQuerySchema
  .extend({ keep: selection, source: selection })
  .refine((value) => value.keep.id !== value.source.id);
export const directoryImportSchema = directoryKindQuerySchema.extend({
  csv: z.string().min(1).max(MAX_CSV_CHARACTERS),
  preview: z.boolean(),
});
export const directoryImportResultSchema = z.strictObject({
  rows: z.number().int().nonnegative(),
  imported: z.number().int().nonnegative(),
  errors: z.array(
    z.strictObject({ row: z.number().int().positive(), message: z.string() }),
  ),
});
export const directoryRecordSchema = z.strictObject({
  ...selection.shape,
  kind: directoryKindSchema,
  name: z.string(),
  summary: z.string(),
  locked: z.boolean(),
  createdAt: z.iso.datetime(),
  owner: crmRecordSummarySchema.nullable(),
  values: directoryFieldValuesSchema,
});
export const directoryResultSchema = z.strictObject({
  record: directoryRecordSchema,
});
export const directoryResultsSchema = z.strictObject({
  records: z.array(directoryRecordSchema),
});
export const directoryPageSchema = directoryResultsSchema.extend({
  total: z.number().int().nonnegative(),
  nextCursor: z.uuid().nullable(),
});
export const CSV_HEADERS = {
  lead: [
    'firstName',
    'lastName',
    'email',
    'phone',
    'title',
    'companyName',
    'source',
    'status',
  ],
  contact: ['firstName', 'lastName', 'email', 'phone', 'title', 'companyId'],
  company: ['name', 'industry', 'website'],
  deal: [
    'name',
    'amount',
    'currency',
    'expectedCloseDate',
    'pipelineId',
    'stageId',
    'contactId',
    'companyId',
  ],
} as const;
export type DirectoryKind = z.infer<typeof directoryKindSchema>;
export type DirectoryQuery = z.infer<typeof directoryQuerySchema>;
export type DirectoryFilters = z.infer<typeof directoryFiltersSchema>;
export type DirectoryFieldInput = z.infer<typeof directoryFieldInputSchema>;
export type DirectoryField = z.infer<typeof directoryFieldSchema>;
export type DirectoryFieldUpdate = z.infer<typeof directoryFieldUpdateSchema>;
export type DirectoryValuesInput = z.infer<typeof directoryValuesInputSchema>;
export type DirectoryView = z.infer<typeof directoryViewSchema>;
export type DirectoryViewInput = z.infer<typeof directoryViewInputSchema>;
export type DirectoryViewUpdate = z.infer<typeof directoryViewUpdateSchema>;
export type DirectoryRecord = z.infer<typeof directoryRecordSchema>;
export type DirectoryBulk = z.infer<typeof directoryBulkSchema>;
export type DirectoryMerge = z.infer<typeof directoryMergeSchema>;
export type DirectoryImport = z.infer<typeof directoryImportSchema>;
export type DirectoryImportResult = z.infer<typeof directoryImportResultSchema>;
