import { z } from 'zod';
import { roleKeySchema } from './authorization';
import { platformReasonSchema } from './platform';
import { organizationDirectoryQuerySchema } from './organizations';

export const AUDIT_ACTIONS = {
  'platform.workspace_suspended': {
    label: 'Workspace suspended',
    scope: 'workspace',
    resourceType: 'platform',
  },
  'platform.workspace_restored': {
    label: 'Workspace restored',
    scope: 'workspace',
    resourceType: 'platform',
  },
  'platform.reports_paused': {
    label: 'Scheduled reports paused',
    scope: 'workspace',
    resourceType: 'platform',
  },
  'platform.reports_resumed': {
    label: 'Scheduled reports resumed',
    scope: 'workspace',
    resourceType: 'platform',
  },
  'platform.webhooks_paused': {
    label: 'Webhook delivery paused',
    scope: 'workspace',
    resourceType: 'platform',
  },
  'platform.webhooks_resumed': {
    label: 'Webhook delivery resumed',
    scope: 'workspace',
    resourceType: 'platform',
  },
  'platform.trial_extended': {
    label: 'Trial extended by seven days',
    scope: 'workspace',
    resourceType: 'platform',
  },
  'platform.subscription_refreshed': {
    label: 'Subscription refreshed',
    scope: 'workspace',
    resourceType: 'platform',
  },
  'billing.checkout_started': {
    label: 'Subscription checkout started',
    scope: 'workspace',
    resourceType: 'billing',
  },
  'billing.portal_opened': {
    label: 'Billing portal opened',
    scope: 'workspace',
    resourceType: 'billing',
  },
  'report.saved': {
    label: 'Report saved',
    scope: 'workspace',
    resourceType: 'report',
  },
  'report.deleted': {
    label: 'Report deleted',
    scope: 'workspace',
    resourceType: 'report',
  },
  'report.generation_requested': {
    label: 'AI report generation requested',
    scope: 'workspace',
    resourceType: 'report',
  },
  'mcp.connection_approved': {
    label: 'MCP connection approved',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'mcp.connection_revoked': {
    label: 'MCP connection revoked',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'mcp.crm_lookup': {
    label: 'CRM data retrieved through MCP',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'mcp.support_enabled': {
    label: 'MCP support connector enabled',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'mcp.support_disabled': {
    label: 'MCP support connector disabled',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'mcp.support_lookup': {
    label: 'MCP support lookup requested',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'integration.template_saved': {
    label: 'Email template saved',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'integration.ai_email_requested': {
    label: 'AI email draft requested',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'integration.email_queued': {
    label: 'Contact email queued',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'integration.meeting_transcription_requested': {
    label: 'Meeting transcription requested',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'integration.meeting_recap_requested': {
    label: 'Meeting recap requested',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'integration.meeting_recap_prepared': {
    label: 'Meeting recap prepared',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'integration.meeting_recap_saved': {
    label: 'Meeting recap saved',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'integration.meeting_saved': {
    label: 'Meeting saved',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'integration.meeting_cancelled': {
    label: 'Meeting cancelled',
    scope: 'workspace',
    resourceType: 'integration',
  },
  'workflow.draft_requested': {
    label: 'AI workflow draft requested',
    scope: 'workspace',
    resourceType: 'workflow',
  },
  'workflow.created': {
    label: 'Workflow created',
    scope: 'workspace',
    resourceType: 'workflow',
  },
  'workflow.updated': {
    label: 'Workflow updated',
    scope: 'workspace',
    resourceType: 'workflow',
  },
  'workflow.enabled': {
    label: 'Workflow enabled',
    scope: 'workspace',
    resourceType: 'workflow',
  },
  'workflow.paused': {
    label: 'Workflow paused',
    scope: 'workspace',
    resourceType: 'workflow',
  },
  'workflow.approved': {
    label: 'Workflow run approved',
    scope: 'workspace',
    resourceType: 'workflow',
  },
  'workflow.retried': {
    label: 'Workflow run retried',
    scope: 'workspace',
    resourceType: 'workflow',
  },
  'sales.recommendations_requested': {
    label: 'Sales recommendations requested',
    scope: 'workspace',
    resourceType: 'sales',
  },
  'sales.target_saved': {
    label: 'Sales target saved',
    scope: 'workspace',
    resourceType: 'sales_target',
  },
  'directory.natural_search_requested': {
    label: 'Natural-language search requested',
    scope: 'workspace',
    resourceType: 'directory',
  },
  'directory.assistant_requested': {
    label: 'CRM assistant requested',
    scope: 'workspace',
    resourceType: 'directory',
  },
  'directory.field_created': {
    label: 'Directory field added',
    scope: 'workspace',
    resourceType: 'directory',
  },
  'directory.field_updated': {
    label: 'Directory field updated',
    scope: 'workspace',
    resourceType: 'directory',
  },
  'directory.values_updated': {
    label: 'Custom record fields updated',
    scope: 'workspace',
    resourceType: 'directory',
  },
  'directory.tagged': {
    label: 'Record tagged in bulk',
    scope: 'workspace',
    resourceType: 'directory',
  },
  'directory.imported': {
    label: 'CRM records imported',
    scope: 'workspace',
    resourceType: 'directory',
  },
  'directory.merged': {
    label: 'Duplicate records merged',
    scope: 'workspace',
    resourceType: 'directory',
  },
  'activity.conversation_summary_requested': {
    label: 'Conversation summary requested',
    scope: 'workspace',
    resourceType: 'activity',
  },
  'activity.conversation_summary_prepared': {
    label: 'Conversation summary prepared',
    scope: 'workspace',
    resourceType: 'activity',
  },
  'activity.conversation_summary_saved': {
    label: 'Conversation summary saved',
    scope: 'workspace',
    resourceType: 'activity',
  },
  'activity.created': {
    label: 'Activity added',
    scope: 'workspace',
    resourceType: 'activity',
  },
  'activity.updated': {
    label: 'Activity updated',
    scope: 'workspace',
    resourceType: 'activity',
  },
  'activity.deleted': {
    label: 'Activity removed',
    scope: 'workspace',
    resourceType: 'activity',
  },
  'activity.completed': {
    label: 'Task completed',
    scope: 'workspace',
    resourceType: 'activity',
  },
  'activity.reopened': {
    label: 'Task reopened',
    scope: 'workspace',
    resourceType: 'activity',
  },
  'deal.risk_prioritization_requested': {
    label: 'Deal risk prioritization requested',
    scope: 'workspace',
    resourceType: 'deal',
  },
  'deal.created': {
    label: 'Deal created',
    scope: 'workspace',
    resourceType: 'deal',
  },
  'deal.updated': {
    label: 'Deal updated',
    scope: 'workspace',
    resourceType: 'deal',
  },
  'deal.deleted': {
    label: 'Deal deleted',
    scope: 'workspace',
    resourceType: 'deal',
  },
  'deal.assigned': {
    label: 'Deal owner changed',
    scope: 'workspace',
    resourceType: 'deal',
  },
  'deal.moved': {
    label: 'Deal moved',
    scope: 'workspace',
    resourceType: 'deal',
  },
  'pipeline.created': {
    label: 'Pipeline created',
    scope: 'workspace',
    resourceType: 'pipeline',
  },
  'pipeline.updated': {
    label: 'Pipeline updated',
    scope: 'workspace',
    resourceType: 'pipeline',
  },
  'pipeline.deleted': {
    label: 'Pipeline deleted',
    scope: 'workspace',
    resourceType: 'pipeline',
  },
  'contact.assigned': {
    label: 'Contact owner changed',
    scope: 'workspace',
    resourceType: 'contact',
  },
  'company.assigned': {
    label: 'Company owner changed',
    scope: 'workspace',
    resourceType: 'company',
  },
  'lead.created': {
    label: 'Lead created',
    scope: 'workspace',
    resourceType: 'lead',
  },
  'lead.updated': {
    label: 'Lead updated',
    scope: 'workspace',
    resourceType: 'lead',
  },
  'lead.deleted': {
    label: 'Lead deleted',
    scope: 'workspace',
    resourceType: 'lead',
  },
  'lead.assigned': {
    label: 'Lead owner changed',
    scope: 'workspace',
    resourceType: 'lead',
  },
  'lead.scored': {
    label: 'Lead score generated',
    scope: 'workspace',
    resourceType: 'lead',
  },
  'lead.converted': {
    label: 'Lead converted',
    scope: 'workspace',
    resourceType: 'lead',
  },
  'lead.status_changed': {
    label: 'Lead status changed',
    scope: 'workspace',
    resourceType: 'lead',
  },
  'lead_settings.updated': {
    label: 'Lead settings updated',
    scope: 'workspace',
    resourceType: 'workspace',
  },
  'company.created': {
    label: 'Company created',
    scope: 'workspace',
    resourceType: 'company',
  },
  'company.updated': {
    label: 'Company updated',
    scope: 'workspace',
    resourceType: 'company',
  },
  'company.deleted': {
    label: 'Company deleted',
    scope: 'workspace',
    resourceType: 'company',
  },
  'contact.created': {
    label: 'Contact created',
    scope: 'workspace',
    resourceType: 'contact',
  },
  'contact.updated': {
    label: 'Contact updated',
    scope: 'workspace',
    resourceType: 'contact',
  },
  'contact.deleted': {
    label: 'Contact deleted',
    scope: 'workspace',
    resourceType: 'contact',
  },
  'account.registered': {
    label: 'Account created',
    scope: 'account',
    resourceType: 'account',
  },
  'account.email_verified': {
    label: 'Email verified',
    scope: 'account',
    resourceType: 'account',
  },
  'account.password_reset': {
    label: 'Password reset',
    scope: 'account',
    resourceType: 'account',
  },
  'session.created': {
    label: 'Signed in',
    scope: 'account',
    resourceType: 'session',
  },
  'session.ended': {
    label: 'Signed out',
    scope: 'account',
    resourceType: 'session',
  },
  'session.revoked': {
    label: 'Session ended',
    scope: 'account',
    resourceType: 'session',
  },
  'session.others_revoked': {
    label: 'Other sessions ended',
    scope: 'account',
    resourceType: 'session',
  },
  'profile.updated': {
    label: 'Profile updated',
    scope: 'account',
    resourceType: 'profile',
  },
  'preferences.updated': {
    label: 'Preferences saved',
    scope: 'account',
    resourceType: 'preferences',
  },
  'appearance.updated': {
    label: 'Appearance defaults saved',
    scope: 'account',
    resourceType: 'preferences',
  },
  'onboarding.skipped': {
    label: 'Setup step skipped',
    scope: 'account',
    resourceType: 'onboarding',
  },
  'onboarding.restored': {
    label: 'Setup step restored',
    scope: 'account',
    resourceType: 'onboarding',
  },
  'workspace.created': {
    label: 'Workspace created',
    scope: 'workspace',
    resourceType: 'workspace',
  },
  'workspace.updated': {
    label: 'Workspace settings updated',
    scope: 'workspace',
    resourceType: 'workspace',
  },
  'workspace.settings_reviewed': {
    label: 'Workspace defaults reviewed',
    scope: 'workspace',
    resourceType: 'workspace',
  },
  'member.role_changed': {
    label: 'Member role changed',
    scope: 'workspace',
    resourceType: 'membership',
  },
  'member.removed': {
    label: 'Member removed',
    scope: 'workspace',
    resourceType: 'membership',
  },
  'invitation.created': {
    label: 'Invitation queued',
    scope: 'workspace',
    resourceType: 'invitation',
  },
  'invitation.resent': {
    label: 'Invitation resend queued',
    scope: 'workspace',
    resourceType: 'invitation',
  },
  'invitation.revoked': {
    label: 'Invitation revoked',
    scope: 'workspace',
    resourceType: 'invitation',
  },
  'invitation.accepted': {
    label: 'Invitation accepted',
    scope: 'workspace',
    resourceType: 'invitation',
  },
  'team.created': {
    label: 'Team created',
    scope: 'workspace',
    resourceType: 'team',
  },
  'team.updated': {
    label: 'Team updated',
    scope: 'workspace',
    resourceType: 'team',
  },
  'team.deleted': {
    label: 'Team deleted',
    scope: 'workspace',
    resourceType: 'team',
  },
  'team.member_added': {
    label: 'Member added to team',
    scope: 'workspace',
    resourceType: 'team',
  },
  'team.member_removed': {
    label: 'Member removed from team',
    scope: 'workspace',
    resourceType: 'team',
  },
} as const;
export type AuditAction = keyof typeof AUDIT_ACTIONS;
export const auditActionSchema = z.enum(
  Object.keys(AUDIT_ACTIONS) as [AuditAction, ...AuditAction[]],
);
export const auditFieldSchema = z.enum([
  'name',
  'description',
  'slug',
  'locale',
  'timeZone',
  'defaultLocale',
  'teamNotifications',
  'theme',
  'sidebarCollapsed',
  'preferencesReviewed',
  'workspaceReviewed',
  'preferences',
  'collaborators',
  'team',
  'workspace-settings',
]);
export const auditMetadataSchema = z.strictObject({
  platformReason: platformReasonSchema.optional(),
  summaryRecordRevision: z.number().int().min(0).max(2147483646).optional(),
  fields: z.array(auditFieldSchema).max(10).optional(),
  fromRole: roleKeySchema.optional(),
  toRole: roleKeySchema.optional(),
  count: z.number().int().nonnegative().max(2147483647).optional(),
});
export const auditQuerySchema = organizationDirectoryQuerySchema
  .extend({
    action: auditActionSchema.optional(),
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
  })
  .refine(
    (value) =>
      !value.from || !value.to || new Date(value.from) <= new Date(value.to),
    { path: ['from'], message: 'The start date must not follow the end date.' },
  );
export type AuditMetadata = z.infer<typeof auditMetadataSchema>;
export type AuditField = z.infer<typeof auditFieldSchema>;
export type AuditQuery = z.infer<typeof auditQuerySchema>;
export const auditEventSchema = z.strictObject({
  id: z.uuid(),
  action: z.union([auditActionSchema, z.literal('legacy')]),
  actionLabel: z.string(),
  actor: z.strictObject({ id: z.uuid().nullable(), name: z.string() }),
  resource: z.strictObject({
    type: z.string(),
    id: z.uuid().nullable(),
    label: z.string(),
  }),
  details: z.array(z.string()).max(10),
  createdAt: z.iso.datetime(),
});
export const auditListSchema = z.strictObject({
  events: z.array(auditEventSchema).max(50),
  total: z.number().int().nonnegative(),
  nextCursor: z.uuid().nullable(),
});
export type AuditEvent = z.infer<typeof auditEventSchema>;
