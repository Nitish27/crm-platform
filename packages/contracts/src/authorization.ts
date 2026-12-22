import { z } from 'zod';

export const ROLE_KEYS = [
  'OWNER',
  'ADMIN',
  'MANAGER',
  'MEMBER',
  'VIEWER',
] as const;
export const roleKeySchema = z.enum(ROLE_KEYS);
export type RoleKey = z.infer<typeof roleKeySchema>;
export const PERMISSION_KEYS = [
  'organization.read',
  'organization.update',
  'audit.read',
  'members.read',
  'members.invite',
  'members.update',
  'members.remove',
  'teams.read',
  'teams.create',
  'teams.update',
  'teams.delete',
  'roles.read',
  'roles.manage',
  'companies.read',
  'companies.create',
  'companies.update',
  'companies.delete',
  'contacts.read',
  'contacts.create',
  'contacts.update',
  'contacts.delete',
  'leads.read',
  'leads.create',
  'leads.update',
  'leads.delete',
  'leads.convert',
  'leads.configure',
  'crm.assign',
  'deals.read',
  'deals.create',
  'deals.update',
  'deals.delete',
  'pipelines.read',
  'pipelines.manage',
  'activities.read',
  'activities.write',
  'activities.delete',
  'directory.read',
  'directory.configure',
  'directory.import',
  'directory.export',
  'directory.merge',
  'sales.read',
  'sales.targets.manage',
  'workflows.read',
  'workflows.manage',
  'reports.read',
  'reports.manage',
  'integrations.read',
  'integrations.manage',
  'webhooks.use',
  'billing.read',
  'billing.manage',
] as const;
export const permissionKeySchema = z.enum(PERMISSION_KEYS);
export type PermissionKey = z.infer<typeof permissionKeySchema>;
const crmEditorPermissions = [
  'companies.read',
  'companies.create',
  'companies.update',
  'contacts.read',
  'contacts.create',
  'contacts.update',
  'leads.read',
  'leads.create',
  'leads.update',
  'leads.convert',
  'deals.read',
  'deals.create',
  'deals.update',
  'pipelines.read',
  'activities.read',
  'activities.write',
  'directory.read',
  'sales.read',
  'reports.read',
  'integrations.read',
] as const;
export const DEFAULT_ROLE_PERMISSIONS: Record<
  RoleKey,
  readonly PermissionKey[]
> = {
  OWNER: PERMISSION_KEYS,
  ADMIN: PERMISSION_KEYS.filter(
    (key) => key !== 'roles.manage' && key !== 'billing.manage',
  ),
  MANAGER: [
    'organization.read',
    'members.read',
    'teams.read',
    'teams.create',
    'teams.update',
    'teams.delete',
    'roles.read',
    'crm.assign',
    'pipelines.manage',
    'directory.configure',
    'directory.import',
    'directory.export',
    'sales.targets.manage',
    'workflows.read',
    'workflows.manage',
    'reports.manage',
    'integrations.manage',
    'webhooks.use',
    ...crmEditorPermissions,
  ],
  MEMBER: [
    'organization.read',
    'members.read',
    'teams.read',
    ...crmEditorPermissions,
  ],
  VIEWER: [
    'organization.read',
    'members.read',
    'teams.read',
    'companies.read',
    'contacts.read',
    'leads.read',
    'deals.read',
    'pipelines.read',
    'activities.read',
    'directory.read',
    'sales.read',
    'reports.read',
    'integrations.read',
  ],
};
export const roleSummarySchema = z.strictObject({
  id: z.uuid(),
  key: roleKeySchema,
  name: z.string(),
});
export const roleViewSchema = roleSummarySchema.extend({
  permissions: z.array(permissionKeySchema),
});
export const roleCatalogSchema = z.strictObject({
  roles: z.array(roleViewSchema),
});
export const workspaceAccessSchema = z.strictObject({
  organizationId: z.uuid(),
  membershipId: z.uuid(),
  role: roleSummarySchema,
  permissions: z.array(permissionKeySchema),
  assignableRoles: z.array(roleSummarySchema),
});
export const collaborationErrorCodeSchema = z.enum([
  'FORBIDDEN',
  'ROLE_NOT_ASSIGNABLE',
  'LAST_OWNER',
  'ALREADY_MEMBER',
  'INVITATION_PENDING',
  'INVALID_INVITATION',
  'INVITATION_EMAIL_MISMATCH',
  'INVITATION_CLOSED',
  'TEAM_NAME_UNAVAILABLE',
]);
export type WorkspaceAccess = z.infer<typeof workspaceAccessSchema>;
export type WorkspaceRole = z.infer<typeof roleSummarySchema>;
export type CollaborationErrorCode = z.infer<
  typeof collaborationErrorCodeSchema
>;
