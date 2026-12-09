import { z } from 'zod';
import { roleSummarySchema } from './authorization';
import {
  organizationDirectoryQuerySchema,
  organizationSummarySchema,
} from './organizations';
import { accountTokenSchema, emailRequestSchema } from './auth';

export const collaborationQuerySchema = organizationDirectoryQuerySchema;
export const memberRoleInputSchema = z.strictObject({
  roleId: z.uuid('Choose a valid role.'),
});
export const memberViewSchema = z.strictObject({
  id: z.uuid(),
  user: z.strictObject({ id: z.uuid(), name: z.string(), email: z.email() }),
  role: roleSummarySchema,
  joinedAt: z.iso.datetime(),
  status: z.literal('ACTIVE'),
  teams: z.array(z.strictObject({ id: z.uuid(), name: z.string() })),
  canChangeRole: z.boolean(),
  canRemove: z.boolean(),
  lastOwner: z.boolean(),
});
export const memberListSchema = z.strictObject({
  members: z.array(memberViewSchema),
  total: z.number().int().nonnegative(),
  nextCursor: z.uuid().nullable(),
});
export const invitationInputSchema = emailRequestSchema.extend({
  roleId: z.uuid('Choose a valid role.'),
});
export const invitationViewSchema = z.strictObject({
  id: z.uuid(),
  email: z.email(),
  role: roleSummarySchema,
  status: z.enum(['PENDING', 'EXPIRED', 'ACCEPTED', 'REVOKED']),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  inviterName: z.string(),
  canResend: z.boolean(),
  canRevoke: z.boolean(),
});
export const invitationListSchema = z.strictObject({
  invitations: z.array(invitationViewSchema),
  total: z.number().int().nonnegative(),
  nextCursor: z.uuid().nullable(),
});
export const invitationTokenInputSchema = z.strictObject({
  token: accountTokenSchema,
});
export const invitationPreviewSchema = z.strictObject({
  name: z.string(),
  slug: z.string(),
  role: z.string(),
  expiresAt: z.iso.datetime(),
});
export const invitationAcceptedSchema = z.strictObject({
  organization: organizationSummarySchema,
});
const teamName = z
  .string()
  .trim()
  .min(1, 'Enter a team name.')
  .max(100, 'Use no more than 100 characters.')
  .refine(
    (name) =>
      [...name].every(
        (character) =>
          character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127,
      ),
    'Enter a valid team name.',
  );
export const teamInputSchema = z.strictObject({
  name: teamName,
  description: z
    .string()
    .trim()
    .max(500, 'Use no more than 500 characters.')
    .default(''),
});
export const teamViewSchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  createdAt: z.iso.datetime(),
  memberCount: z.number().int().nonnegative(),
});
export const teamResultSchema = z.strictObject({ team: teamViewSchema });
export const teamListSchema = z.strictObject({
  teams: z.array(teamViewSchema),
  total: z.number().int().nonnegative(),
  nextCursor: z.uuid().nullable(),
});
export const teamMemberListSchema = z.strictObject({
  members: z.array(
    z.strictObject({
      membershipId: z.uuid(),
      name: z.string(),
      email: z.email(),
      role: z.string(),
      joinedAt: z.iso.datetime(),
    }),
  ),
  total: z.number().int().nonnegative(),
  nextCursor: z.uuid().nullable(),
});
export type CollaborationQuery = z.infer<typeof collaborationQuerySchema>;
export type MemberView = z.infer<typeof memberViewSchema>;
export type InvitationInput = z.infer<typeof invitationInputSchema>;
export type InvitationView = z.infer<typeof invitationViewSchema>;
export type TeamInput = z.infer<typeof teamInputSchema>;
export type TeamView = z.infer<typeof teamViewSchema>;
