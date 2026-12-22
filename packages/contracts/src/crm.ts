import { z } from 'zod';
import { organizationDirectoryQuerySchema } from './organizations';
import { revisionSchema } from './settings';
import { leadScoreSnapshotSchema } from './lead-scoring';
import { CALL_OUTCOMES, MEETING_OUTCOMES } from './activity-outcomes';

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\p{Cc}]*$/u, 'Remove control characters.');
const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.union([z.literal(''), z.email('Enter a valid email address.')]));
const website = text(300).refine((value) => {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return /^https?:\/\//i.test(value) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}, 'Enter a full HTTP or HTTPS website address.');

const companyFields = z.strictObject({
  name: text(120).min(1, 'Enter a company name.'),
  industry: text(100),
  website,
});
const contactFields = z.strictObject({
  firstName: text(100).min(1, 'Enter a first name.'),
  lastName: text(100),
  email,
  phone: text(50),
  title: text(120),
  companyId: z.uuid().nullable(),
});
export const companyInputSchema = companyFields.extend({
  industry: companyFields.shape.industry.default(''),
  website: website.default(''),
});
export const contactInputSchema = contactFields.extend({
  lastName: contactFields.shape.lastName.default(''),
  email: email.default(''),
  phone: contactFields.shape.phone.default(''),
  title: contactFields.shape.title.default(''),
  companyId: contactFields.shape.companyId.default(null),
});
export const crmRevisionInputSchema = z.strictObject({
  revision: revisionSchema,
});
export const companyUpdateSchema = companyFields
  .partial()
  .extend(crmRevisionInputSchema.shape);
export const contactUpdateSchema = contactFields
  .partial()
  .extend(crmRevisionInputSchema.shape);

const recordView = {
  id: z.uuid(),
  revision: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  owner: z.strictObject({ id: z.uuid(), name: z.string() }).nullable(),
};
export const crmRecordSummarySchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
});
export const companyViewSchema = crmRecordSummarySchema.extend({
  ...recordView,
  website: z.string(),
  industry: z.string(),
  contactCount: z.number().int().nonnegative().nullable(),
});
export const contactViewSchema = z.strictObject({
  ...recordView,
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  phone: z.string(),
  title: z.string(),
  company: crmRecordSummarySchema.nullable(),
});
export const LEAD_STATUSES = [
  'NEW',
  'ATTEMPTING',
  'CONNECTED',
  'QUALIFIED',
  'DISQUALIFIED',
  'CONVERTED',
] as const;
/** Statuses a person works from. Disqualified and Converted are closed. */
export const OPEN_LEAD_STATUSES = [
  'NEW',
  'ATTEMPTING',
  'CONNECTED',
  'QUALIFIED',
] as const;
export const leadStatusSchema = z.enum(LEAD_STATUSES);
export const openLeadStatusSchema = z.enum(OPEN_LEAD_STATUSES);
export const editableLeadStatusSchema = leadStatusSchema.exclude(['CONVERTED']);
export const LEAD_STATUS_LABELS: Record<
  z.infer<typeof leadStatusSchema>,
  string
> = {
  NEW: 'New',
  ATTEMPTING: 'Attempting',
  CONNECTED: 'Connected',
  QUALIFIED: 'Qualified',
  DISQUALIFIED: 'Disqualified',
  CONVERTED: 'Converted',
};
export const isOpenLeadStatus = (
  status: z.infer<typeof leadStatusSchema>,
): status is z.infer<typeof openLeadStatusSchema> =>
  (OPEN_LEAD_STATUSES as readonly string[]).includes(status);
/** Why a lead was disqualified, with an optional note and reopen date. */
export const leadDisqualificationInputSchema = z.strictObject({
  reasonId: z.uuid('Choose a reason.'),
  note: text(1000).default(''),
  reopenOn: z.iso.date('Enter a date.').nullable().default(null),
});
/** Disqualifying needs a reason; a reason without disqualifying is refused. */
export const checkLeadDisqualification = <
  T extends { status?: string | undefined; disqualification?: unknown },
>(
  value: T,
  context: z.RefinementCtx<T>,
) => {
  if (value.status === 'DISQUALIFIED' && !value.disqualification)
    context.addIssue({
      code: 'custom',
      path: ['disqualification'],
      message: 'Choose a reason.',
    });
  if (value.disqualification && value.status !== 'DISQUALIFIED')
    context.addIssue({
      code: 'custom',
      path: ['disqualification'],
      message: 'Give a reason only when disqualifying.',
    });
};
const leadFields = contactFields.omit({ companyId: true }).extend({
  companyName: text(120),
  source: text(100),
  status: editableLeadStatusSchema,
});
export const leadInputSchema = leadFields.extend({
  ...contactInputSchema.omit({ companyId: true }).shape,
  companyName: leadFields.shape.companyName.default(''),
  source: leadFields.shape.source.default(''),
  status: openLeadStatusSchema.default('NEW'),
});
export const leadUpdateSchema = leadFields
  .partial()
  .extend({
    ...crmRevisionInputSchema.shape,
    disqualification: leadDisqualificationInputSchema.optional(),
  })
  .superRefine(checkLeadDisqualification);
const leadTouchSchema = z.strictObject({
  kind: z.enum(['CALL', 'MEETING']),
  outcome: z.enum([...CALL_OUTCOMES, ...MEETING_OUTCOMES]).nullable(),
  direction: z.enum(['OUTBOUND', 'INBOUND']).nullable(),
  occurredAt: z.iso.datetime(),
});
export const leadViewSchema = leadFields.extend({
  ...recordView,
  status: leadStatusSchema,
  score: leadScoreSnapshotSchema.nullable().optional(),
  convertedAt: z.iso.datetime().nullable(),
  convertedContact: crmRecordSummarySchema.nullable(),
  convertedCompany: crmRecordSummarySchema.nullable(),
  statusChangedAt: z.iso.datetime(),
  firstTouchAt: z.iso.datetime().nullable(),
  reopenCount: z.number().int().nonnegative(),
  disqualification: z
    .strictObject({
      reason: crmRecordSummarySchema.nullable(),
      note: z.string(),
      reopenOn: z.iso.date().nullable(),
    })
    .nullable(),
  lastTouch: leadTouchSchema.nullable(),
  nextTask: z
    .strictObject({
      id: z.uuid(),
      title: z.string(),
      dueDate: z.iso.date().nullable(),
    })
    .nullable(),
});
export const leadConvertSchema = crmRevisionInputSchema.extend({
  company: z.discriminatedUnion('mode', [
    z.strictObject({ mode: z.literal('none') }),
    z.strictObject({ mode: z.literal('new') }),
    z.strictObject({ mode: z.literal('existing'), companyId: z.uuid() }),
  ]),
});
export const crmAssignmentSchema = crmRevisionInputSchema.extend({
  ownerMembershipId: z.uuid().nullable(),
});
const page = {
  total: z.number().int().nonnegative(),
  nextCursor: z.uuid().nullable(),
};
export const companyListSchema = z.strictObject({
  ...page,
  companies: z.array(companyViewSchema),
});
export const contactListSchema = z.strictObject({
  ...page,
  contacts: z.array(contactViewSchema),
});
export const companyResultSchema = z.strictObject({
  company: companyViewSchema,
});
export const contactResultSchema = z.strictObject({
  contact: contactViewSchema,
});
export const crmOwnerFilterSchema = z.enum(['mine', 'unassigned']);
export const companyQuerySchema = organizationDirectoryQuerySchema.extend({
  owner: crmOwnerFilterSchema.optional(),
});
export const contactQuerySchema = companyQuerySchema.extend({
  companyId: z.uuid().optional(),
});
export type CompanyInput = z.infer<typeof companyInputSchema>;
export type ContactInput = z.infer<typeof contactInputSchema>;
export type CompanyUpdate = z.infer<typeof companyUpdateSchema>;
export type ContactUpdate = z.infer<typeof contactUpdateSchema>;
export type CompanyView = z.infer<typeof companyViewSchema>;
export type ContactView = z.infer<typeof contactViewSchema>;
export type ContactQuery = z.infer<typeof contactQuerySchema>;

export const LEAD_VIEWS = [
  'all',
  'mine',
  'unassigned',
  'open',
  'closed',
] as const;
export const LEAD_QUEUES = [
  'first_touch',
  'over_target',
  'no_next_step',
  'follow_up_due',
] as const;
export const LEAD_SORTS = ['attention', 'newest', 'oldest'] as const;
export const leadListViewSchema = z.enum(LEAD_VIEWS);
export const leadQueueSchema = z.enum(LEAD_QUEUES);
export const leadSortSchema = z.enum(LEAD_SORTS);
export const leadQuerySchema = companyQuerySchema.extend({
  status: leadStatusSchema.optional(),
  view: leadListViewSchema.default('all'),
  queue: leadQueueSchema.optional(),
  sort: leadSortSchema.default('oldest'),
});
export const leadListSchema = z.strictObject({
  ...page,
  leads: z.array(leadViewSchema),
  today: z.iso.date(),
  responseTargetMinutes: z.number().int().positive(),
});
export const leadResultSchema = z.strictObject({ lead: leadViewSchema });
export type LeadInput = z.infer<typeof leadInputSchema>;
export type LeadUpdate = z.infer<typeof leadUpdateSchema>;
export type LeadView = z.infer<typeof leadViewSchema>;
export type LeadQuery = z.infer<typeof leadQuerySchema>;
export type LeadStatus = z.infer<typeof leadStatusSchema>;
export type OpenLeadStatus = z.infer<typeof openLeadStatusSchema>;
export type EditableLeadStatus = z.infer<typeof editableLeadStatusSchema>;
export type LeadDisqualificationInput = z.infer<
  typeof leadDisqualificationInputSchema
>;
export type LeadListView = z.infer<typeof leadListViewSchema>;
export type LeadQueue = z.infer<typeof leadQueueSchema>;
export type LeadSort = z.infer<typeof leadSortSchema>;
export type LeadConvert = z.infer<typeof leadConvertSchema>;
export type CrmAssignment = z.infer<typeof crmAssignmentSchema>;
export type CrmOwnerFilter = z.infer<typeof crmOwnerFilterSchema>;
export type CompanyQuery = z.infer<typeof companyQuerySchema>;
