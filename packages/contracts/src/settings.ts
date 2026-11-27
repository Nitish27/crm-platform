import { z } from 'zod';
import { registrationSchema } from './auth';
import { organizationDetailsSchema } from './organizations';

export const revisionSchema = z.number().int().min(0).max(2147483646);
export const formattingLocaleSchema = z.enum(['en', 'en-US', 'en-GB']);
export const timeZoneSchema = organizationDetailsSchema.shape.timeZone.unwrap();
export const profileInputSchema = z.strictObject({
  name: registrationSchema.shape.name,
  revision: revisionSchema,
});
export const preferenceViewSchema = z.strictObject({
  theme: z.enum(['system', 'light', 'dark']),
  sidebarCollapsed: z.boolean(),
  locale: formattingLocaleSchema,
  timeZone: z.string(),
  teamNotifications: z.boolean(),
  revision: revisionSchema,
  reviewedAt: z.iso.datetime().nullable(),
  appearanceSavedAt: z.iso.datetime().nullable(),
});
export const preferencesInputSchema = z.strictObject({
  locale: formattingLocaleSchema,
  timeZone: timeZoneSchema,
  teamNotifications: z.boolean(),
  revision: revisionSchema,
});
export const appearanceInputSchema = z.strictObject({
  theme: z.enum(['system', 'light', 'dark']),
  sidebarCollapsed: z.boolean(),
  revision: revisionSchema,
});
export const accountSettingsSchema = z.strictObject({
  profile: z.strictObject({
    name: z.string(),
    email: z.email(),
    emailVerified: z.literal(true),
    createdAt: z.iso.datetime(),
    revision: revisionSchema,
  }),
  preferences: preferenceViewSchema,
});
export const workspaceSettingsInputSchema = organizationDetailsSchema.extend({
  timeZone: timeZoneSchema,
  defaultLocale: formattingLocaleSchema,
  revision: revisionSchema,
});
export const workspaceSettingsSchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  timeZone: z.string(),
  defaultLocale: formattingLocaleSchema,
  revision: revisionSchema,
  reviewedAt: z.iso.datetime().nullable(),
});
export type ProfileInput = z.infer<typeof profileInputSchema>;
export type PreferencesInput = z.infer<typeof preferencesInputSchema>;
export type AppearanceInput = z.infer<typeof appearanceInputSchema>;
export type AccountSettings = z.infer<typeof accountSettingsSchema>;
export type WorkspaceSettingsInput = z.infer<
  typeof workspaceSettingsInputSchema
>;
