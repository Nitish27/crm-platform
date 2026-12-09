import { z } from 'zod';
import {
  activityNoteInputSchema,
  activityRecordSchema,
  isPlainActivityText,
} from './activities';
import { crmRevisionInputSchema } from './crm';

export const CONVERSATION_SOURCE_LIMIT = 10_000;
const plain = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(isPlainActivityText, 'Use plain text.');
const recordRevision = crmRevisionInputSchema.extend({
  record: activityRecordSchema,
});

export const conversationSummaryAccessSchema = z.strictObject({
  available: z.boolean(),
});
export const conversationSummaryInputSchema = recordRevision.extend({
  conversation: plain(CONVERSATION_SOURCE_LIMIT).min(
    30,
    'Paste at least 30 characters.',
  ),
});
export const conversationSummarySchema = z.strictObject({
  title: activityNoteInputSchema.shape.title,
  overview: plain(2000),
  keyPoints: z.array(plain(280)).max(8),
  actionItems: z.array(plain(280)).max(8),
});
export const conversationSummaryDraftSchema = z.strictObject({
  draftId: z.uuid(),
  summary: conversationSummarySchema,
});
export const conversationSummaryApprovalSchema = recordRevision.extend({
  draftId: z.uuid(),
  ...activityNoteInputSchema.pick({ title: true, body: true }).shape,
});

export type ConversationSummaryInput = z.infer<
  typeof conversationSummaryInputSchema
>;
export type ConversationSummaryApproval = z.infer<
  typeof conversationSummaryApprovalSchema
>;
export type ConversationSummary = z.infer<typeof conversationSummarySchema>;
