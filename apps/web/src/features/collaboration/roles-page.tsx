import { Badge } from '@crm/ui';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { PermissionKey, RoleKey } from '@crm/contracts';
import { Check } from 'lucide-react';
import { PageHeader } from '../../app/components/page-header';
import { SettingsLayout } from '../settings/settings-layout';
import { PageSkeleton } from '../../app/components/page-skeleton';
import {
  CollaborationAccess,
  type CollaborationContext,
} from './collaboration-access';
import { rolesOptions } from './queries';
import { DirectoryError } from './directory-controls';

const labels: Record<PermissionKey, string> = {
  'organization.read': 'View workspace',
  'organization.update': 'Edit workspace settings',
  'audit.read': 'View workspace audit history',
  'members.read': 'View workspace members',
  'members.invite': 'Invite eligible members',
  'members.update': 'Change eligible member roles',
  'members.remove': 'Remove eligible members',
  'teams.read': 'View teams',
  'teams.create': 'Create teams',
  'teams.update': 'Edit teams and their memberships',
  'teams.delete': 'Delete teams',
  'companies.read': 'View CRM companies',
  'companies.create': 'Create CRM companies',
  'companies.update': 'Edit CRM companies',
  'companies.delete': 'Delete CRM companies',
  'contacts.read': 'View CRM contacts',
  'contacts.create': 'Create CRM contacts',
  'contacts.update': 'Edit CRM contacts',
  'contacts.delete': 'Delete CRM contacts',
  'leads.read': 'View CRM leads',
  'leads.create': 'Create CRM leads',
  'leads.update': 'Edit CRM leads',
  'leads.delete': 'Delete CRM leads',
  'leads.convert': 'Convert qualified CRM leads',
  'leads.configure':
    'Manage lead sources, disqualify reasons and the response target',
  'crm.assign': 'Assign CRM record ownership',
  'deals.read': 'View deals',
  'deals.create': 'Create deals',
  'deals.update': 'Edit and move deals',
  'deals.delete': 'Delete deals',
  'pipelines.read': 'View sales pipelines',
  'pipelines.manage': 'Configure pipelines and stages',
  'activities.read': 'View activities and attachments',
  'activities.write': 'Add and edit activities',
  'activities.delete': 'Delete activities',
  'directory.read': 'Search directories and save personal views',
  'directory.configure': 'Manage custom fields',
  'directory.import': 'Import CSV records',
  'directory.export': 'Export CSV records',
  'directory.merge': 'Merge duplicate records',
  'sales.read': 'View sales reports',
  'sales.targets.manage': 'Manage monthly sales targets',
  'workflows.read': 'View workflows and run history',
  'workflows.manage': 'Configure and run workflows',
  'reports.read': 'Read workspace reports',
  'reports.manage': 'Save and schedule reports',
  'integrations.read': 'Read workspace communication and integration history',
  'integrations.manage': 'Manage templates and meetings and send contact email',
  'webhooks.use': 'Use configured workflow webhooks',
  'billing.read': 'Read billing, plan limits, and invoices',
  'billing.manage': 'Manage the workspace subscription',
  'roles.read': 'View roles and permissions',
  'roles.manage': 'Manage workspace role assignments',
};
const descriptions: Record<RoleKey, string> = {
  OWNER: 'Full workspace access and ownership control.',
  ADMIN: 'Manage people and teams, except owners and other admins.',
  MANAGER: 'Manage teams and assign CRM record owners.',
  MEMBER: 'Browse people and teams, and add or edit CRM records.',
  VIEWER: 'Browse people, teams and CRM records.',
};
export function RolesPage() {
  return (
    <SettingsLayout>
      <CollaborationAccess permission="roles.read">
        {(context) => <RolesContent context={context} />}
      </CollaborationAccess>
    </SettingsLayout>
  );
}
function RolesContent({ context }: { context: CollaborationContext }) {
  const roles = useQuery(rolesOptions(context));
  return (
    <div className="collaboration-page">
      <PageHeader
        eyebrow="CLEAR ACCESS, SHARED TRUST"
        title="Roles"
        description={`Understand how access is shared in ${context.organizationName}.`}
      />
      {roles.isPending ? (
        <PageSkeleton />
      ) : roles.isError ? (
        <DirectoryError
          error={roles.error}
          retry={() => void roles.refetch()}
        />
      ) : (
        <div className="collaboration-role-grid">
          {roles.data.roles.map((role) => (
            <section
              className="collaboration-role-card"
              key={role.id}
              aria-labelledby={`role-${role.id}`}
            >
              <h2 id={`role-${role.id}`}>
                {role.name}
                {role.id === context.access.role.id && (
                  <Badge tone="accent">Your role</Badge>
                )}
              </h2>
              <p>{descriptions[role.key]}</p>
              <ul className="collaboration-permissions">
                {role.permissions.map((permission) => (
                  <li key={permission}>
                    <Check size={14} aria-hidden="true" />
                    {labels[permission]}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <p className="collaboration-footnote">
        Default role definitions are fixed. Permissions shown apply to the
        features currently available. Change eligible people’s roles from{' '}
        <Link to="/members">Members</Link>.
      </p>
    </div>
  );
}
