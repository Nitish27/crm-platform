import { z } from 'zod';
import { organizationDirectoryQuerySchema } from './organizations';

export const notificationQuerySchema = organizationDirectoryQuerySchema;
export const notificationViewSchema = z.strictObject({
  id: z.uuid(),
  kind: z.literal('TEAM_ASSIGNED'),
  organizationId: z.uuid(),
  organizationName: z.string(),
  teamId: z.uuid(),
  teamName: z.string(),
  createdAt: z.iso.datetime(),
  readAt: z.iso.datetime().nullable(),
});
export const notificationListSchema = z.strictObject({
  notifications: z.array(notificationViewSchema),
  total: z.number().int().nonnegative(),
  unreadCount: z.number().int().nonnegative(),
  nextCursor: z.uuid().nullable(),
});
