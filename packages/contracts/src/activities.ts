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
export const activityKindSchema = z.enum([
  'NOTE',
  'TASK',
  'TAG',
  'FILE',
  'CALL',
  'MEETING',
]);
export const ACTIVITY_LABELS = {
  NOTE: 'Note',
  TASK: 'Task',
  TAG: 'Tag',
  FILE: 'File',
  CALL: 'Call',
  MEETING: 'Meeting',
} as const;
export const CALL_OUTCOMES = [
  'CONNECTED',
  'LEFT_VOICEMAIL',
  'NO_ANSWER',
  'BUSY',
  'WRONG_NUMBER',
] as const;
export const MEETING_OUTCOMES = [
  'HELD',
  'NO_SHOW',
  'RESCHEDULED',
  'CANCELLED',
] as const;
export const callOutcomeSchema = z.enum(CALL_OUTCOMES);
export const meetingOutcomeSchema = z.enum(MEETING_OUTCOMES);
export const activityOutcomeSchema = z.enum([
  ...CALL_OUTCOMES,
  ...MEETING_OUTCOMES,
]);
export const ACTIVITY_OUTCOME_LABELS = {
  CONNECTED: 'Connected',
  LEFT_VOICEMAIL: 'Left voicemail',
  NO_ANSWER: 'No answer',
  BUSY: 'Busy',
  WRONG_NUMBER: 'Wrong number',
  HELD: 'Held',
  NO_SHOW: 'No-show',
  RESCHEDULED: 'Rescheduled',
  CANCELLED: 'Cancelled',
} as const;
export const callDirectionSchema = z.enum(['OUTBOUND', 'INBOUND']);
export const CALL_DIRECTION_LABELS = {
  OUTBOUND: 'Outbound',
  INBOUND: 'Inbound',
} as const;
/** Who added an activity: a member, or a workflow acting for the workspace. */
export const activitySourceSchema = z.enum(['MEMBER', 'AUTOMATION']);
/** Counts stop one past this, and the page then shows "1,000+". */
export const MAX_ACTIVITY_COUNT = 1000;
export const MAX_ACTIVITY_MINUTES = 24 * 60;
/** How far a clock may run ahead before a time counts as the future. */
const CLOCK_SLACK_MS = 5 * 60_000;
const EARLIEST_ACTIVITY = Date.parse('2000-01-01T00:00:00.000Z');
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
const occurredAt = z.iso.datetime({ offset: true }).refine((value) => {
  const time = Date.parse(value);
  return time >= EARLIEST_ACTIVITY && time <= Date.now() + CLOCK_SLACK_MS;
}, 'Choose a time that has already happened.');
const durationMinutes = z
  .number()
  .int()
  .min(0)
  .max(MAX_ACTIVITY_MINUTES, 'Enter at most 1,440 minutes.')
  .nullable();
/** A task for the author, saved together with the call or meeting. */
export const activityFollowUpSchema = z.strictObject({
  title,
  dueDate: z.iso.date(),
});
const interaction = {
  record: activityRecordSchema,
  title,
  body: body.default(''),
  occurredAt,
  durationMinutes: durationMinutes.default(null),
  followUp: activityFollowUpSchema.optional(),
};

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
  z.strictObject({
    kind: z.literal('CALL'),
    ...interaction,
    outcome: callOutcomeSchema,
    direction: callDirectionSchema,
  }),
  z.strictObject({
    kind: z.literal('MEETING'),
    ...interaction,
    outcome: meetingOutcomeSchema,
  }),
]);
export const activityUpdateSchema = z.discriminatedUnion('kind', [
  crmRevisionInputSchema.extend({
    kind: z.literal('NOTE'),
    title: title.optional(),
    body: body.min(1, 'Enter a note.').optional(),
    /** Pinning a note unpins the record's previous one. */
    pinned: z.boolean().optional(),
  }),
  crmRevisionInputSchema.extend({
    kind: z.literal('CALL'),
    title: title.optional(),
    body: body.optional(),
    occurredAt: occurredAt.optional(),
    outcome: callOutcomeSchema.optional(),
    direction: callDirectionSchema.optional(),
    durationMinutes: durationMinutes.optional(),
  }),
  crmRevisionInputSchema.extend({
    kind: z.literal('MEETING'),
    title: title.optional(),
    body: body.optional(),
    occurredAt: occurredAt.optional(),
    outcome: meetingOutcomeSchema.optional(),
    durationMinutes: durationMinutes.optional(),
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
const activityQueryFields = organizationDirectoryQuerySchema.extend({
  recordKind: activityRecordKindSchema.optional(),
  recordId: z.uuid().optional(),
  /** With a company or contact, also its contacts' and deals' activity. */
  related: z.literal('true').optional(),
  /** Only a record's pinned note. */
  pinned: z.literal('true').optional(),
  /** Yourself, workflows, or one member by membership ID. */
  author: z
    .union([z.literal('me'), z.literal('automation'), z.uuid()])
    .optional(),
  recordType: activityRecordKindSchema.optional(),
  /** When it happened, from this instant inclusive. */
  from: z.iso.datetime({ offset: true }).optional(),
  /** When it happened, before this instant. */
  to: z.iso.datetime({ offset: true }).optional(),
  outcome: activityOutcomeSchema.optional(),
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
});
const recordPair = {
  check: (query: { recordKind?: unknown; recordId?: unknown }) =>
    Boolean(query.recordKind) === Boolean(query.recordId),
  issue: {
    path: ['recordId'],
    message: 'Choose a record type and ID together.',
  },
};
const relatedRecords = {
  check: (query: { related?: unknown; recordKind?: string | undefined }) =>
    !query.related ||
    query.recordKind === 'company' ||
    query.recordKind === 'contact',
  issue: {
    path: ['related'],
    message: 'Only companies and contacts have related records.',
  },
};
export const activityQuerySchema = activityQueryFields
  .refine(recordPair.check, recordPair.issue)
  .refine(relatedRecords.check, relatedRecords.issue)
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
  /** Who added it. A removed member keeps their name and loses the link. */
  author: z
    .strictObject({ membershipId: z.uuid().nullable(), name: z.string() })
    .nullable(),
  source: activitySourceSchema,
  /** When it happened. Equal to createdAt unless it was logged later. */
  occurredAt: z.iso.datetime(),
  /** Calls and meetings only. */
  outcome: activityOutcomeSchema.nullable(),
  /** Calls only. */
  direction: callDirectionSchema.nullable(),
  durationMinutes: z.number().int().nonnegative().nullable(),
  /** A note pinned to the top of its record. */
  pinned: z.boolean(),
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
/** The feed's filters, for counting each type. */
export const activityCountsQuerySchema = activityQueryFields
  .pick({
    q: true,
    recordKind: true,
    recordId: true,
    related: true,
    author: true,
    recordType: true,
    from: true,
    to: true,
    outcome: true,
  })
  .refine(recordPair.check, recordPair.issue)
  .refine(relatedRecords.check, relatedRecords.issue);
const activityCount = z.number().int().nonnegative();
export const activityCountsSchema = z.strictObject({
  /** Each stops at MAX_ACTIVITY_COUNT + 1. */
  counts: z.strictObject({
    ALL: activityCount,
    ...(Object.fromEntries(
      activityKindSchema.options.map((kind) => [kind, activityCount]),
    ) as Record<z.infer<typeof activityKindSchema>, typeof activityCount>),
  }),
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
export type ActivityOutcome = z.infer<typeof activityOutcomeSchema>;
export type CallOutcome = z.infer<typeof callOutcomeSchema>;
export type MeetingOutcome = z.infer<typeof meetingOutcomeSchema>;
export type CallDirection = z.infer<typeof callDirectionSchema>;
export type ActivitySource = z.infer<typeof activitySourceSchema>;
export type ActivityFollowUp = z.infer<typeof activityFollowUpSchema>;
export type ActivityCountsQuery = z.infer<typeof activityCountsQuerySchema>;
export type ActivityCounts = z.infer<typeof activityCountsSchema>;
export type TaskState = z.infer<typeof taskStateSchema>;
export type OpenTaskStatus = z.infer<typeof openTaskStatusSchema>;
export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type TaskPriority = z.infer<typeof taskPrioritySchema>;
export type TaskDue = z.infer<typeof taskDueSchema>;
export type TaskSummary = z.infer<typeof taskSummarySchema>;
export type TaskSummaryQuery = z.infer<typeof taskSummaryQuerySchema>;
