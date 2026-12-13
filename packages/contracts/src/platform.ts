import { z } from 'zod';
import { billingStatusSchema } from './billing';
import { crmRevisionInputSchema } from './crm';

export const platformRoleSchema = z.enum(['SUPPORT', 'ADMIN']);
export const platformAccessSchema = z.strictObject({
  role: platformRoleSchema.nullable(),
});
export const PLATFORM_REASON_LABELS = {
  WORKSPACE_REQUEST: 'Workspace request',
  BILLING_SUPPORT: 'Billing support',
  SECURITY_REVIEW: 'Security review',
  SERVICE_MAINTENANCE: 'Service maintenance',
} as const;
export const platformReasonSchema = z.enum([
  'WORKSPACE_REQUEST',
  'BILLING_SUPPORT',
  'SECURITY_REVIEW',
  'SERVICE_MAINTENANCE',
]);
export const PLATFORM_ACTIONS = {
  SUSPEND: 'platform.workspace_suspended',
  RESTORE: 'platform.workspace_restored',
  PAUSE_REPORTS: 'platform.reports_paused',
  RESUME_REPORTS: 'platform.reports_resumed',
  PAUSE_WEBHOOKS: 'platform.webhooks_paused',
  RESUME_WEBHOOKS: 'platform.webhooks_resumed',
  EXTEND_TRIAL: 'platform.trial_extended',
  REFRESH_SUBSCRIPTION: 'platform.subscription_refreshed',
} as const;
const platformIntentSchema = z.enum([
  'SUSPEND',
  'RESTORE',
  'PAUSE_REPORTS',
  'RESUME_REPORTS',
  'PAUSE_WEBHOOKS',
  'RESUME_WEBHOOKS',
  'EXTEND_TRIAL',
  'REFRESH_SUBSCRIPTION',
]);
export const platformActionSchema = crmRevisionInputSchema.extend({
  intent: platformIntentSchema,
  reason: platformReasonSchema,
});
export const platformDirectoryQuerySchema = z.strictObject({
  q: z.string().trim().max(100).default(''),
  state: z.enum(['all', 'active', 'suspended']).default('all'),
  cursor: z.uuid().optional(),
});
const count = z.number().int().nonnegative();
const timestamp = z.iso.datetime().nullable();
const workspace = z.strictObject({
  ...crmRevisionInputSchema.shape,
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  createdAt: z.iso.datetime(),
  suspendedAt: timestamp,
  reportsPaused: z.boolean(),
  webhooksPaused: z.boolean(),
  members: count,
  workflows: count,
  reports: count,
  plan: z.enum(['FREE', 'PRO']),
  source: z.enum(['FREE', 'TRIAL', 'SUBSCRIPTION']),
  billingStatus: billingStatusSchema,
  trialEndsAt: timestamp,
  currentPeriodEnd: timestamp,
  trialExtendedAt: timestamp,
  canRefreshSubscription: z.boolean(),
});
const queue = z.strictObject({ pending: count, attention: count });
const queues = z.strictObject({
  workflows: queue,
  reports: queue,
  mail: queue,
  webhooks: queue,
});
const auditEvent = z.strictObject({
  id: z.uuid(),
  organizationId: z.uuid(),
  workspaceName: z.string(),
  label: z.string(),
  actor: z.string(),
  reason: platformReasonSchema.nullable(),
  createdAt: z.iso.datetime(),
});
export const platformOverviewSchema = z.strictObject({
  workspaces: count,
  suspended: count,
  trials: count,
  subscriptions: count,
  newWorkspaces30d: count,
  queues,
  activity: z.array(auditEvent),
});
export const platformWorkspacesSchema = z.strictObject({
  workspaces: z.array(workspace),
  nextCursor: z.uuid().nullable(),
});
export const platformWorkspaceSchema = z.strictObject({
  workspace,
  queues,
  activity: z.array(auditEvent),
});
export type PlatformRole = z.infer<typeof platformRoleSchema>;
export type PlatformIntent = z.infer<typeof platformIntentSchema>;
export type PlatformAction = z.infer<typeof platformActionSchema>;
export type PlatformDirectoryQuery = z.infer<
  typeof platformDirectoryQuerySchema
>;
export type PlatformOverview = z.infer<typeof platformOverviewSchema>;
export type PlatformWorkspace = z.infer<typeof workspace>;
export type PlatformWorkspaceDetail = z.infer<typeof platformWorkspaceSchema>;
export type PlatformReason = z.infer<typeof platformReasonSchema>;
