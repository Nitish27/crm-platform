import { z } from 'zod';
import { crmOwnerFilterSchema } from './crm';
import { directoryKindSchema, directorySearchSchema } from './directory';
import {
  NATURAL_SEARCH_GROUP_LIMIT,
  naturalSearchResultsSchema,
} from './natural-search';
import { reportResultSchema } from './reporting';

export const MAX_ASSISTANT_QUESTION_LENGTH = 500;
export const MAX_ASSISTANT_TOOLS = 3;
export const MAX_ASSISTANT_REPORT_ROWS = 8;
export const crmAssistantInputSchema = z.strictObject({
  query: z
    .string()
    .trim()
    .min(1)
    .max(MAX_ASSISTANT_QUESTION_LENGTH)
    .regex(/^[^\p{Cc}]+$/u),
});
export const crmAssistantAccessSchema = z.strictObject({
  available: z.boolean(),
});
export const assistantRecordFilterSchema = z.strictObject({
  kind: directoryKindSchema,
  keywords: directorySearchSchema.shape.q.nullable(),
  owner: crmOwnerFilterSchema.nullable(),
});
const evidenceSchema = z.discriminatedUnion('tool', [
  z.strictObject({
    tool: z.literal('find_records'),
    filter: assistantRecordFilterSchema,
    records: naturalSearchResultsSchema.shape.records.max(
      NATURAL_SEARCH_GROUP_LIMIT,
    ),
    hasMore: z.boolean(),
  }),
  z.strictObject({
    tool: z.literal('run_report'),
    report: reportResultSchema.extend({
      rows: reportResultSchema.shape.rows.max(MAX_ASSISTANT_REPORT_ROWS),
    }),
  }),
]);
export const crmAssistantResultsSchema = z.strictObject({
  evidence: z.array(evidenceSchema).min(1).max(MAX_ASSISTANT_TOOLS),
});
export type AssistantRecordFilter = z.infer<typeof assistantRecordFilterSchema>;
export type AssistantEvidence = z.infer<typeof evidenceSchema>;
