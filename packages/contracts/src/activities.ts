import { z } from 'zod';
import { crmRecordSummarySchema, crmRevisionInputSchema } from './crm';
import { organizationDirectoryQuerySchema } from './organizations';

export const MAX_FILES_PER_RECORD = 10;
export const MAX_ATTACHMENT_BYTES = 1024 * 1024;
export const MAX_ATTACHMENT_BASE64 = Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4;
export const ATTACHMENT_ACCEPT = '.pdf,.png,.jpg,.jpeg,.txt';
export const activityRecordKindSchema = z.enum([
  'lead',
  'contact',
  'company',
  'deal',
]);
export const activityKindSchema = z.enum(['NOTE', 'TASK', 'TAG', 'FILE']);
export const ACTIVITY_LABELS = {
  NOTE: 'Note',
  TASK: 'Task',
  TAG: 'Tag',
  FILE: 'File',
} as const;
export const taskStateSchema = z.enum(['open', 'completed', 'overdue']);
export const activityRecordSchema = z.strictObject({
  kind: activityRecordKindSchema,
  id: z.uuid(),
});
const title = z
  .string()
  .trim()
  .min(1, 'Enter a title.')
  .max(140)
  .regex(/^[^\p{Cc}]+$/u);
export function isPlainActivityText(value: string) {
  return !/\p{Cc}/u.test(value.replace(/[\t\r\n]/g, ''));
}
const body = z
  .string()
  .trim()
  .max(8000)
  .refine(isPlainActivityText, 'Use plain text.');
const dueDate = z.iso.date().nullable();
const assigneeMembershipId = z.uuid().nullable();

export const activityNoteInputSchema = z.strictObject({
  kind: z.literal('NOTE'),
  record: activityRecordSchema,
  title,
  body: body.min(1, 'Enter a note.'),
});
export const activityInputSchema = z.discriminatedUnion('kind', [
  activityNoteInputSchema,
  z.strictObject({
    kind: z.literal('TASK'),
    record: activityRecordSchema,
    title,
    body: body.default(''),
    dueDate: dueDate.default(null),
    assigneeMembershipId: assigneeMembershipId.optional(),
  }),
  z.strictObject({
    kind: z.literal('TAG'),
    record: activityRecordSchema,
    title: title.max(40),
  }),
]);
export const activityUpdateSchema = z.discriminatedUnion('kind', [
  crmRevisionInputSchema.extend({
    kind: z.literal('NOTE'),
    title: title.optional(),
    body: body.min(1, 'Enter a note.').optional(),
  }),
  crmRevisionInputSchema.extend({
    kind: z.literal('TASK'),
    title: title.optional(),
    body: body.optional(),
    dueDate: dueDate.optional(),
    assigneeMembershipId: assigneeMembershipId.optional(),
    completed: z.boolean().optional(),
  }),
]);
export const activityFileInputSchema = z.strictObject({
  record: activityRecordSchema,
  name: title.regex(
    /^[^/\\:]+\.(pdf|png|jpe?g|txt)$/i,
    'Choose a PDF, PNG, JPEG or text file.',
  ),
  content: z.string().min(4).max(MAX_ATTACHMENT_BASE64),
});
export const activityQuerySchema = organizationDirectoryQuerySchema
  .extend({
    recordKind: activityRecordKindSchema.optional(),
    recordId: z.uuid().optional(),
    kind: activityKindSchema.optional(),
    taskState: taskStateSchema.optional(),
    mine: z.literal('true').optional(),
    sort: z.enum(['newest', 'due']).default('newest'),
  })
  .refine((query) => Boolean(query.recordKind) === Boolean(query.recordId), {
    path: ['recordId'],
    message: 'Choose a record type and ID together.',
  })
  .refine(
    (query) =>
      !(query.taskState || query.mine || query.sort === 'due') ||
      query.kind === 'TASK',
    {
      path: ['kind'],
      message: 'Task filters require the task activity type.',
    },
  );
export const activityViewSchema = z.strictObject({
  ...crmRevisionInputSchema.shape,
  id: z.uuid(),
  kind: activityKindSchema,
  title: z.string(),
  body: z.string(),
  dueDate,
  completedAt: z.iso.datetime().nullable(),
  assignee: crmRecordSummarySchema.nullable(),
  record: activityRecordSchema.extend({ name: z.string() }),
  file: z
    .strictObject({
      name: z.string(),
      size: z.number().int().positive().max(MAX_ATTACHMENT_BYTES),
    })
    .nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export const activityResultSchema = z.strictObject({
  activity: activityViewSchema,
});
export const activityListSchema = z.strictObject({
  total: z.number().int().nonnegative(),
  nextCursor: z.uuid().nullable(),
  activities: z.array(activityViewSchema),
});
export type ActivityRecord = z.infer<typeof activityRecordSchema>;
export type ActivityKind = z.infer<typeof activityKindSchema>;
export type ActivityInput = z.infer<typeof activityInputSchema>;
export type ActivityUpdate = z.infer<typeof activityUpdateSchema>;
export type ActivityFileInput = z.infer<typeof activityFileInputSchema>;
export type ActivityQuery = z.infer<typeof activityQuerySchema>;
export type ActivityView = z.infer<typeof activityViewSchema>;
export type TaskState = z.infer<typeof taskStateSchema>;
