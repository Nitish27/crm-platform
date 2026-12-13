import { z } from 'zod';
import { activityNoteInputSchema, isPlainActivityText } from './activities';
import { conversationSummarySchema } from './conversation-summary';
import { crmRevisionInputSchema } from './crm';

export const MAX_MEETING_AUDIO_BYTES = 4 * 1024 * 1024;
export const MAX_MEETING_AUDIO_BASE64 =
  Math.ceil(MAX_MEETING_AUDIO_BYTES / 3) * 4;
export const MAX_MEETING_TRANSCRIPT = 16_000;
export const meetingTranscriptSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_MEETING_TRANSCRIPT)
  .refine(isPlainActivityText, 'Use plain text.');
export const meetingAudioInputSchema = crmRevisionInputSchema.extend({
  audio: z.string().min(16).max(MAX_MEETING_AUDIO_BASE64),
});
export const meetingTranscriptResultSchema = z.strictObject({
  transcript: meetingTranscriptSchema,
});
export const meetingRecapInputSchema = crmRevisionInputSchema.extend({
  transcript: meetingTranscriptSchema.min(30, 'Enter at least 30 characters.'),
});
const point = conversationSummarySchema.shape.keyPoints.element;
export const meetingSummarySchema = conversationSummarySchema.extend({
  decisions: z.array(point).max(5),
  keyPoints: z.array(point).max(5),
  actionItems: z.array(point).max(5),
});
export const meetingRecapDraftSchema = z.strictObject({
  draftId: z.uuid(),
  summary: meetingSummarySchema,
});
export const meetingRecapApprovalSchema = crmRevisionInputSchema.extend({
  draftId: z.uuid(),
  ...activityNoteInputSchema.pick({ title: true, body: true }).shape,
});
export const meetingRecapSchema = meetingRecapApprovalSchema.extend({
  savedAt: z.iso.datetime(),
});
export const meetingRecapStateSchema = z.strictObject({
  recap: meetingRecapSchema.nullable(),
  available: z.boolean(),
});
export type MeetingAudioInput = z.infer<typeof meetingAudioInputSchema>;
export type MeetingRecapInput = z.infer<typeof meetingRecapInputSchema>;
export type MeetingRecapApproval = z.infer<typeof meetingRecapApprovalSchema>;
export type MeetingRecap = z.infer<typeof meetingRecapSchema>;
export type MeetingSummary = z.infer<typeof meetingSummarySchema>;
