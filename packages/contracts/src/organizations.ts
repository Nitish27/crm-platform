import { z } from 'zod';
import { authProblemSchema, authErrorCodeSchema } from './auth';
import { collaborationErrorCodeSchema } from './authorization';
import { settingsErrorCodeSchema } from './settings-errors';
import { crmErrorCodeSchema } from './crm-errors';
import { billingErrorCodeSchema } from './billing';
import { platformErrorCodeSchema } from './platform-errors';

const reserved = new Set([
  'admin',
  'api',
  'auth',
  'settings',
  'onboarding',
  'workspace',
  'workspaces',
  'system',
  'support',
  'new',
  'current',
]);
export const organizationDetailsSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a workspace name.')
    .max(120, 'Use no more than 120 characters.')
    .refine(
      (name) =>
        [...name].every((character) => {
          const code = character.charCodeAt(0);
          return code >= 32 && code !== 127;
        }),
      'Enter a valid workspace name.',
    ),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Use at least 3 characters.')
    .max(80, 'Use no more than 80 characters.')
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Use letters, numbers, and single hyphens between words.',
    )
    .refine(
      (slug) => !reserved.has(slug),
      'Choose a different workspace identifier.',
    ),
  timeZone: z
    .string()
    .trim()
    .max(80)
    .refine((value) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }, 'Choose a valid time zone.')
    .default('UTC'),
});
export const organizationCreationSchema = organizationDetailsSchema.extend({
  requestKey: z.uuid(),
});
export const organizationSelectionSchema = z.strictObject({
  organizationId: z.uuid('Choose a valid workspace.'),
});
export const organizationDirectoryQuerySchema = z.strictObject({
  q: z.string().trim().max(100, 'Use a shorter search.').default(''),
  cursor: z.uuid('This page is no longer available.').optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const organizationSummarySchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  suspendedAt: z.iso.datetime().optional(),
  membership: z.strictObject({
    id: z.uuid(),
    joinedAt: z.iso.datetime(),
    role: z.strictObject({
      key: z.enum(['OWNER', 'ADMIN', 'MANAGER', 'MEMBER', 'VIEWER']),
      name: z.string(),
    }),
  }),
});
export const organizationDirectorySchema = z.strictObject({
  organizations: z.array(organizationSummarySchema),
  activeOrganization: organizationSummarySchema.nullable(),
  total: z.number().int().nonnegative(),
  nextCursor: z.uuid().nullable(),
});
export const organizationViewSchema = organizationSummarySchema.extend({
  createdAt: z.iso.datetime(),
  timeZone: z.string(),
  defaultLocale: z.string(),
  memberCount: z.number().int().min(1),
});
export const organizationCreatedSchema = z.strictObject({
  organization: organizationSummarySchema,
});
export const organizationSelectedSchema = z.strictObject({
  activeOrganization: organizationSummarySchema,
});
export const organizationErrorCodeSchema = z.enum([
  'SLUG_UNAVAILABLE',
  'WORKSPACE_REQUIRED',
  'REQUEST_CONFLICT',
]);
export const apiProblemSchema = authProblemSchema.extend({
  code: z.union([
    authErrorCodeSchema,
    organizationErrorCodeSchema,
    collaborationErrorCodeSchema,
    settingsErrorCodeSchema,
    crmErrorCodeSchema,
    billingErrorCodeSchema,
    platformErrorCodeSchema,
  ]),
});
export type ApiErrorCode = z.infer<typeof apiProblemSchema>['code'];
export type OrganizationCreation = z.infer<typeof organizationCreationSchema>;
export type OrganizationDetails = z.infer<typeof organizationDetailsSchema>;
export type OrganizationDirectoryQuery = z.infer<
  typeof organizationDirectoryQuerySchema
>;
export type OrganizationSummary = z.infer<typeof organizationSummarySchema>;
export type OrganizationDirectory = z.infer<typeof organizationDirectorySchema>;
export type OrganizationView = z.infer<typeof organizationViewSchema>;
export type OrganizationErrorCode = z.infer<typeof organizationErrorCodeSchema>;
