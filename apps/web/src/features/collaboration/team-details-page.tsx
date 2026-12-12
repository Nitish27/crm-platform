import { useEffect, useState } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@crm/ui';
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '../../app/components/page-header';
import { SettingsLayout } from '../settings/settings-layout';
import { PageSkeleton } from '../../app/components/page-skeleton';
import {
  CollaborationAccess,
  type CollaborationContext,
} from './collaboration-access';
import { teamOptions } from './queries';
import { DirectoryError } from './directory-controls';
import { TeamFormDialog } from './team-form-dialog';
import { TeamDeleteDialog } from './team-delete-dialog';
import { TeamMemberPicker } from './team-member-picker';
import { TeamMembers } from './team-members';

export function TeamDetailsPage() {
  const { teamId } = useParams({ from: '/teams/$teamId' });
  return (
    <SettingsLayout>
      <CollaborationAccess permission="teams.read">
        {(context) => (
          <TeamContent key={teamId} context={context} id={teamId} />
        )}
      </CollaborationAccess>
    </SettingsLayout>
  );
}
function TeamContent({
  context,
  id,
}: {
  context: CollaborationContext;
  id: string;
}) {
  const result = useQuery(teamOptions(context, id));
  useEffect(() => {
    if (result.isSuccess || result.isError)
      document.querySelector<HTMLElement>('#main h1')?.focus();
  }, [id, result.isSuccess, result.isError]);
  const [dialog, setDialog] = useState<'edit' | 'delete' | 'members' | null>(
    null,
  );
  if (result.isPending) return <PageSkeleton />;
  if (result.isError)
    return (
      <div className="collaboration-page">
        <h1 tabIndex={-1}>Team unavailable</h1>
        <DirectoryError
          error={result.error}
          retry={() => void result.refetch()}
        />
        <Link to="/teams">Return to teams</Link>
      </div>
    );
  const team = result.data.team;
  return (
    <div className="collaboration-page">
      <Link to="/teams" className="collaboration-back-link">
        <ArrowLeft size={15} aria-hidden="true" />
        All teams
      </Link>
      <PageHeader
        eyebrow="WORKSPACE TEAM"
        title={team.name}
        description={
          team.description || `A team in ${context.organizationName}.`
        }
        actions={
          <>
            {context.access.permissions.includes('teams.update') && (
              <>
                <Button onClick={() => setDialog('members')}>
                  <Plus size={16} aria-hidden="true" />
                  Add members
                </Button>
                <Button variant="secondary" onClick={() => setDialog('edit')}>
                  <Pencil size={15} aria-hidden="true" />
                  Edit team
                </Button>
              </>
            )}
            {context.access.permissions.includes('teams.delete') && (
              <Button variant="ghost" onClick={() => setDialog('delete')}>
                <Trash2 size={15} aria-hidden="true" />
                Delete team
              </Button>
            )}
          </>
        }
      />
      <TeamMembers context={context} teamId={team.id} />
      <p className="collaboration-footnote">
        Teams organize people. Workspace roles determine what they can do.
      </p>
      {dialog === 'edit' && (
        <TeamFormDialog
          context={context}
          team={team}
          close={() => setDialog(null)}
        />
      )}
      {dialog === 'delete' && (
        <TeamDeleteDialog
          context={context}
          team={team}
          close={() => setDialog(null)}
        />
      )}
      {dialog === 'members' && (
        <TeamMemberPicker
          context={context}
          teamId={team.id}
          close={() => setDialog(null)}
        />
      )}
    </div>
  );
}
