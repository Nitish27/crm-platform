import type { ChecklistItem, PermissionKey } from '@crm/contracts';

export function homeChecklist(input: {
  permissions: readonly PermissionKey[];
  dismissed: string[];
  preferencesReviewed: boolean;
  settingsReviewed: boolean;
  memberCount: number | null;
  teamCount: number | null;
  pendingInvitations: number;
}): ChecklistItem[] {
  const can = (key: PermissionKey) => input.permissions.includes(key);
  const optional = (
    key: ChecklistItem['key'],
    title: string,
    description: string,
    done: boolean,
    action: ChecklistItem['action'],
  ): ChecklistItem => ({
    key,
    title,
    description,
    optional: true,
    action,
    status: done
      ? 'complete'
      : input.dismissed.includes(key)
        ? 'skipped'
        : 'pending',
  });
  return [
    {
      key: 'verified',
      title: 'Email verified',
      description: 'Your account is confirmed.',
      status: 'complete',
      optional: false,
      action: null,
    },
    {
      key: 'workspace',
      title: 'Workspace created',
      description: 'You have a place to work together.',
      status: 'complete',
      optional: false,
      action: null,
    },
    optional(
      'preferences',
      'Make it yours',
      'Review your time zone, date formatting and team alerts.',
      input.preferencesReviewed,
      'preferences',
    ),
    optional(
      'collaborators',
      'Bring a colleague along',
      can('members.invite')
        ? 'Invite someone, or skip this step for now.'
        : 'A workspace administrator can invite colleagues.',
      (input.memberCount ?? 0) > 1 || input.pendingInvitations > 0,
      can('members.invite') ? 'members' : null,
    ),
    optional(
      'team',
      'Create your first team',
      can('teams.create')
        ? 'Organize people around shared work.'
        : 'Ask a workspace administrator or manager to create a team.',
      (input.teamCount ?? 0) > 0,
      can('teams.create') ? 'teams' : null,
    ),
    optional(
      'workspace-settings',
      'Review workspace defaults',
      can('organization.update')
        ? 'Confirm your workspace name, identifier and regional defaults.'
        : 'A workspace administrator can review the shared defaults.',
      input.settingsReviewed,
      can('organization.update') ? 'workspace-settings' : null,
    ),
  ];
}
