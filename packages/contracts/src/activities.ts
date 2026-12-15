import { z } from 'zod';
import { crmRecordSummarySchema, crmRevisionInputSchema } from './crm';
import { DEAL_CURRENCIES, dealAmountSchema } from './deals';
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
export const OPEN_TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'WAITING'] as const;
export const openTaskStatusSchema = z.enum(OPEN_TASK_STATUSES);
export const taskStatusSchema = z.enum([...OPEN_TASK_STATUSES, 'DONE']);
export const TASK_STATUS_LABELS = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  WAITING: 'Waiting',
  DONE: 'Done',
} as const;
export const taskPrioritySchema = z.enum(['HIGH', 'NORMAL', 'LOW']);
export const TASK_PRIORITY_LABELS = {
  HIGH: 'High',
  NORMAL: 'Normal',
  LOW: 'Low',
} as const;
/** Due days counted from today in the workspace time zone. */
export const taskDueSchema = z.enum([
  'overdue',
  'today',
  'next7',
  'later',
  'none',
]);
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
    status: openTaskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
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
  crmRevisionInputSchema
    .extend({
      kind: z.literal('TASK'),
      title: title.optional(),
      body: body.optional(),
      dueDate: dueDate.optional(),
      assigneeMembershipId: assigneeMembershipId.optional(),
      status: taskStatusSchema.optional(),
      priority: taskPrioritySchema.optional(),
      completed: z.boolean().optional(),
    })
    .refine(
      ({ status, completed }) =>
        status === undefined || completed === undefined,
      { path: ['status'], message: 'Set a status or completion, not both.' },
    ),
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
    taskStatus: taskStatusSchema.optional(),
    due: taskDueSchema.optional(),
    priority: taskPrioritySchema.optional(),
    assignee: z.union([z.literal('unassigned'), z.uuid()]).optional(),
    /** Only tasks finished in this many days. */
    completedDays: z.coerce.number().int().min(1).max(366).optional(),
    sort: z.enum(['newest', 'due', 'completed']).default('newest'),
  })
  .refine((query) => Boolean(query.recordKind) === Boolean(query.recordId), {
    path: ['recordId'],
    message: 'Choose a record type and ID together.',
  })
  .refine(
    (query) =>
      !(
        query.taskState ||
        query.mine ||
        query.taskStatus ||
        query.due ||
        query.priority ||
        query.assignee ||
        query.completedDays ||
        query.sort === 'due'
      ) || query.kind === 'TASK',
    {
      path: ['kind'],
      message: 'Task filters require the task activity type.',
    },
  )
  .refine(
    (query) => query.sort !== 'completed' || query.taskStatus === 'DONE',
    { path: ['sort'], message: 'Only finished tasks have a completion date.' },
  );
export const activityViewSchema = z.strictObject({
  ...crmRevisionInputSchema.shape,
  id: z.uuid(),
  kind: activityKindSchema,
  title: z.string(),
  body: z.string(),
  dueDate,
  completedAt: z.iso.datetime().nullable(),
  /** Null unless this is a task. */
  status: taskStatusSchema.nullable(),
  priority: taskPrioritySchema.nullable(),
  assignee: crmRecordSummarySchema.nullable(),
  record: activityRecordSchema.extend({
    name: z.string(),
    /** What is at stake, when the record is a deal. */
    deal: z
      .strictObject({
        amount: dealAmountSchema.nullable(),
        currency: z.enum(DEAL_CURRENCIES),
        stage: z.string(),
      })
      .optional(),
  }),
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
export const taskSummaryQuerySchema = z.strictObject({
  scope: z.enum(['mine', 'all']).default('mine'),
});
const count = z.number().int().nonnegative();
export const taskSummarySchema = z.strictObject({
  /** Today in the workspace time zone. */
  today: z.iso.date(),
  counts: z.strictObject({
    open: count,
    overdue: count,
    today: count,
    high: count,
  }),
  /** People with open tasks, busiest first. Null for one's own tasks, or without permission to see members. */
  assignees: z.array(crmRecordSummarySchema).nullable(),
  moreAssignees: count,
});
export type ActivityRecord = z.infer<typeof activityRecordSchema>;
export type ActivityKind = z.infer<typeof activityKindSchema>;
export type ActivityInput = z.infer<typeof activityInputSchema>;
export type ActivityUpdate = z.infer<typeof activityUpdateSchema>;
export type ActivityFileInput = z.infer<typeof activityFileInputSchema>;
export type ActivityQuery = z.infer<typeof activityQuerySchema>;
export type ActivityView = z.infer<typeof activityViewSchema>;
export type TaskState = z.infer<typeof taskStateSchema>;
export type OpenTaskStatus = z.infer<typeof openTaskStatusSchema>;
export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type TaskPriority = z.infer<typeof taskPrioritySchema>;
export type TaskDue = z.infer<typeof taskDueSchema>;
export type TaskSummary = z.infer<typeof taskSummarySchema>;
export type TaskSummaryQuery = z.infer<typeof taskSummaryQuerySchema>;
