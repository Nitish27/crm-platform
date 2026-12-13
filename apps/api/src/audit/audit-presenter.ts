import {
  AUDIT_ACTIONS,
  PLATFORM_REASON_LABELS,
  auditActionSchema,
  auditMetadataSchema,
  type AuditEvent,
  type AuditField,
} from '@crm/contracts';
import type { AuditLog } from '../generated/prisma/client.js';

const fields: Record<AuditField, string> = {
  name: 'Name',
  description: 'Description',
  slug: 'Identifier',
  locale: 'Date formatting',
  timeZone: 'Time zone',
  defaultLocale: 'Default date formatting',
  teamNotifications: 'Team alerts',
  theme: 'Color theme',
  sidebarCollapsed: 'Sidebar layout',
  preferencesReviewed: 'Preferences review',
  workspaceReviewed: 'Workspace review',
  preferences: 'Personal preferences step',
  collaborators: 'Colleague invitation step',
  team: 'Team setup step',
  'workspace-settings': 'Workspace defaults step',
};
const roleName = (key: string) => key[0]! + key.slice(1).toLowerCase();
export function presentAudit(
  row: AuditLog & { actor: { name: string } | null },
): AuditEvent {
  const action = auditActionSchema.safeParse(row.action);
  const definition = action.success ? AUDIT_ACTIONS[action.data] : null;
  const metadata = auditMetadataSchema.safeParse(row.metadata ?? {});
  const details: string[] = [];
  if (metadata.success) {
    const value = metadata.data;
    if (value.fields?.length)
      details.push(
        `Reviewed or changed: ${value.fields.map((field) => fields[field]).join(', ')}.`,
      );
    if (value.fromRole && value.toRole)
      details.push(
        `Role: ${roleName(value.fromRole)} → ${roleName(value.toRole)}.`,
      );
    else if (value.fromRole)
      details.push(`Previous role: ${roleName(value.fromRole)}.`);
    else if (value.toRole) details.push(`Role: ${roleName(value.toRole)}.`);
    if (value.count !== undefined) details.push(`Affected: ${value.count}.`);
    if (value.platformReason)
      details.push(PLATFORM_REASON_LABELS[value.platformReason]);
  }
  return {
    id: row.id,
    action: action.success ? action.data : 'legacy',
    actionLabel: definition?.label ?? 'Earlier activity',
    actor: {
      id: row.actorUserId,
      name: row.actorName ?? row.actor?.name ?? 'Former account',
    },
    resource: {
      type:
        definition?.resourceType ??
        (row.organizationId ? 'workspace' : 'account'),
      id: row.resourceId,
      label: row.resourceLabel ?? 'Earlier resource',
    },
    details,
    createdAt: row.createdAt.toISOString(),
  };
}
