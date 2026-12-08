import { z } from 'zod';
import { crmRevisionInputSchema } from './crm';
import { isPlainActivityText } from './activities';

const plain = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\p{Cc}]+$/u);
const content = (max: number) =>
  z.string().trim().max(max).refine(isPlainActivityText, 'Use plain text.');
const tokens = ['firstName', 'lastName', 'workspace'] as const;
type Token = (typeof tokens)[number];
const templateToken = /\{\{\s*([^{}]*?)\s*\}\}/g;
function templateText(text: string) {
  return !/[{}]{2}/u.test(
    text.replace(templateToken, (_, token: string) =>
      tokens.some((allowed) => allowed === token) ? '' : '{{',
    ),
  );
}
export function renderEmailTemplate(
  text: string,
  values: Record<Token, string>,
) {
  return text.replace(
    templateToken,
    (_, token: string) => values[token as Token] ?? '',
  );
}
export const emailTemplateInputSchema = z.strictObject({
  name: plain(120),
  subject: plain(200).refine(
    templateText,
    'Use firstName, lastName, or workspace as template fields.',
  ),
  body: content(8000)
    .min(1)
    .refine(
      templateText,
      'Use firstName, lastName, or workspace as template fields.',
    ),
});
export const emailTemplateUpdateSchema = emailTemplateInputSchema.extend(
  crmRevisionInputSchema.shape,
);
const emailTemplateSchema = emailTemplateUpdateSchema.extend({ id: z.uuid() });
export const emailTemplateResultSchema = z.strictObject({
  template: emailTemplateSchema,
});
export const queueEmailSchema = z.strictObject({
  requestKey: z.uuid(),
  contactId: z.uuid(),
  templateId: z.uuid(),
  contactRevision: crmRevisionInputSchema.shape.revision,
  templateRevision: crmRevisionInputSchema.shape.revision,
});
export const AI_EMAIL_PURPOSE_LABELS = {
  INTRODUCTION: 'Introduction',
  FOLLOW_UP: 'Follow-up',
  MEETING: 'Meeting request',
} as const;
export const AI_EMAIL_TONE_LABELS = {
  PROFESSIONAL: 'Professional',
  FRIENDLY: 'Friendly',
  CONCISE: 'Concise',
} as const;
export const aiEmailPurposeSchema = z.enum([
  'INTRODUCTION',
  'FOLLOW_UP',
  'MEETING',
]);
export const aiEmailToneSchema = z.enum([
  'PROFESSIONAL',
  'FRIENDLY',
  'CONCISE',
]);
export const aiEmailDraftInputSchema = queueEmailSchema
  .pick({ contactId: true, contactRevision: true })
  .extend({
    purpose: aiEmailPurposeSchema,
    tone: aiEmailToneSchema,
    brief: content(1200).min(8),
  });
export const emailDraftTextSchema = z.strictObject({
  subject: plain(200),
  body: content(8000).min(1),
});
export const aiEmailDraftResultSchema = z.strictObject({
  draft: emailDraftTextSchema,
});
export const queueDraftEmailSchema = queueEmailSchema
  .pick({
    requestKey: true,
    contactId: true,
    contactRevision: true,
  })
  .extend(emailDraftTextSchema.shape);
const emailMessageSchema = z.strictObject({
  id: z.uuid(),
  contactId: z.uuid(),
  templateId: z.uuid().nullable(),
  status: z.enum(['QUEUED', 'SENT', 'FAILED']),
  createdAt: z.iso.datetime(),
});
export const queuedEmailResultSchema = z.strictObject({
  message: emailMessageSchema,
});

const meetingFields = z.strictObject({
  title: plain(140),
  description: content(4000),
  contactId: z.uuid().nullable(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
});
const meetingTimes = (
  input: Pick<z.infer<typeof meetingFields>, 'startsAt' | 'endsAt'>,
) => new Date(input.endsAt) > new Date(input.startsAt);
export const meetingInputSchema = meetingFields.refine(meetingTimes, {
  path: ['endsAt'],
  message: 'Choose an end time after the start time.',
});
export const meetingUpdateSchema = meetingFields
  .extend(crmRevisionInputSchema.shape)
  .refine(meetingTimes, {
    path: ['endsAt'],
    message: 'Choose an end time after the start time.',
  });
const meetingViewSchema = meetingFields.extend({
  ...crmRevisionInputSchema.shape,
  id: z.uuid(),
  cancelledAt: z.iso.datetime().nullable(),
  hasRecap: z.boolean().optional(),
  canDraftRecap: z.boolean().optional(),
});
export const meetingResultSchema = z.strictObject({
  meeting: meetingViewSchema,
});

export const webhookTargetKeySchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,39}$/);
const webhookTargetSchema = z.strictObject({
  key: webhookTargetKeySchema,
  label: plain(100),
});
export const webhookTargetsSchema = z.strictObject({
  targets: z.array(webhookTargetSchema),
});
const webhookDeliverySchema = z.strictObject({
  id: z.uuid(),
  workflowId: z.uuid(),
  targetKey: webhookTargetKeySchema,
  status: z.enum(['QUEUED', 'DELIVERED', 'FAILED', 'CANCELLED']),
  attempts: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
});
export const integrationsOverviewSchema = z.strictObject({
  aiEmailAvailable: z.boolean().optional(),
  templates: z.array(emailTemplateSchema),
  meetings: z.array(meetingViewSchema),
  messages: z.array(emailMessageSchema),
  deliveries: z.array(webhookDeliverySchema),
});
export type EmailTemplate = z.infer<typeof emailTemplateSchema>;
export type EmailTemplateInput = z.infer<typeof emailTemplateInputSchema>;
export type QueueEmail = z.infer<typeof queueEmailSchema>;
export type QueueDraftEmail = z.infer<typeof queueDraftEmailSchema>;
export type AiEmailDraftInput = z.infer<typeof aiEmailDraftInputSchema>;
export type EmailDraftText = z.infer<typeof emailDraftTextSchema>;
export type EmailMessage = z.infer<typeof emailMessageSchema>;
export type MeetingInput = z.infer<typeof meetingInputSchema>;
export type MeetingUpdate = z.infer<typeof meetingUpdateSchema>;
export type MeetingView = z.infer<typeof meetingViewSchema>;
export type IntegrationsOverview = z.infer<typeof integrationsOverviewSchema>;
