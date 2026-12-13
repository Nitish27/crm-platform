import { z } from 'zod';
import { crmOwnerFilterSchema, leadStatusSchema } from './crm';
import { dealStageKindSchema } from './deals';
import {
  DIRECTORY_KINDS,
  directoryRecordSchema,
  directorySearchSchema,
  directorySortSchema,
} from './directory';

export const MAX_NATURAL_SEARCH_LENGTH = 300;
export const NATURAL_SEARCH_GROUP_LIMIT = 5;
export const naturalSearchInputSchema = z.strictObject({
  query: z
    .string()
    .trim()
    .min(1)
    .max(MAX_NATURAL_SEARCH_LENGTH)
    .regex(/^[^\p{Cc}]+$/u),
});
export const naturalSearchAccessSchema = z.strictObject({
  available: z.boolean(),
});
export const naturalSearchPlanSchema = z.strictObject({
  intent: z.enum(['search', 'unsupported']),
  kind: z.enum(['all', ...DIRECTORY_KINDS]),
  keywords: directorySearchSchema.shape.q.nullable(),
  owner: crmOwnerFilterSchema.nullable(),
  leadStatus: leadStatusSchema.nullable(),
  dealStatus: dealStageKindSchema.nullable(),
  closeFrom: z.iso.date().nullable(),
  closeThrough: z.iso.date().nullable(),
  sort: directorySortSchema,
});
export const naturalSearchFiltersSchema = naturalSearchPlanSchema.omit({
  intent: true,
});
const naturalSearchRecordSchema = directoryRecordSchema.pick({
  id: true,
  kind: true,
  name: true,
  summary: true,
});
export const naturalSearchResultsSchema = z.strictObject({
  filters: naturalSearchFiltersSchema,
  records: z
    .array(naturalSearchRecordSchema)
    .max(NATURAL_SEARCH_GROUP_LIMIT * DIRECTORY_KINDS.length),
  hasMore: z.boolean(),
});
export type NaturalSearchFilters = z.infer<typeof naturalSearchFiltersSchema>;
export type NaturalSearchRecord = z.infer<typeof naturalSearchRecordSchema>;
