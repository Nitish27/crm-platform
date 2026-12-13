import { z } from 'zod';
import { auditEventSchema } from './audit.js';

export const optionalOnboardingStepSchema = z.enum([
  'preferences',
  'collaborators',
  'team',
  'workspace-settings',
]);
export const checklistItemSchema = z.strictObject({
  key: z.enum([
    'verified',
    'workspace',
    ...optionalOnboardingStepSchema.options,
  ]),
  title: z.string(),
  description: z.string(),
  status: z.enum(['complete', 'pending', 'skipped']),
  optional: z.boolean(),
  action: z
    .enum(['preferences', 'members', 'teams', 'workspace-settings'])
    .nullable(),
});
export const workspaceHomeSchema = z.strictObject({
  organizationId: z.uuid(),
  memberCount: z.number().int().nonnegative().nullable(),
  teamCount: z.number().int().nonnegative().nullable(),
  /** Invitations that can still be accepted. Null without the grant. */
  pendingInvitationCount: z.number().int().nonnegative().nullable(),
  people: z
    .array(z.strictObject({ id: z.uuid(), name: z.string(), role: z.string() }))
    .max(5),
  checklist: z.array(checklistItemSchema),
  activityAvailable: z.boolean(),
  activity: z.array(auditEventSchema).max(5),
});
export type OptionalOnboardingStep = z.infer<
  typeof optionalOnboardingStepSchema
>;
export type ChecklistItem = z.infer<typeof checklistItemSchema>;
export type WorkspaceHome = z.infer<typeof workspaceHomeSchema>;
