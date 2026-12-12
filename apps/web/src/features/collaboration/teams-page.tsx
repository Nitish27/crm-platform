import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, StatusMessage } from '@crm/ui';
import { ArrowUpRight, Plus, UsersRound } from 'lucide-react';
import { PageHeader } from '../../app/components/page-header';
import { SettingsLayout } from '../settings/settings-layout';
import { PageSkeleton } from '../../app/components/page-skeleton';
import {
  CollaborationAccess,
  type CollaborationContext,
} from './collaboration-access';
import { teamsOptions } from './queries';
import {
  DirectoryError,
  DirectoryPaging,
  DirectorySearch,
} from './directory-controls';
import { useDirectoryState } from './directory-state';
import { TeamFormDialog } from './team-form-dialog';

export function TeamsPage() {
  return (
    <SettingsLayout>
      <CollaborationAccess permission="teams.read">
        {(context) => <TeamsContent context={context} />}
      </CollaborationAccess>
    </SettingsLayout>
  );
}
function TeamsContent({ context }: { context: CollaborationContext }) {
  const state = useDirectoryState();
  const teams = useQuery(teamsOptions(context, state.search, state.cursor));
  const [create, setCreate] = useState(false);
  return (
    <div className="collaboration-page">
      <PageHeader
        eyebrow="WORK BETTER, TOGETHER"
        title="Teams"
        description={`Bring the right people together in ${context.organizationName}.`}
        actions={
          context.access.permissions.includes('teams.create') && (
            <Button onClick={() => setCreate(true)}>
              <Plus size={16} aria-hidden="true" />
              Create team
            </Button>
          )
        }
      />
      <DirectorySearch id="teams-search" label="Search teams" state={state} />
      {teams.isPending ? (
        <PageSkeleton />
      ) : teams.isError ? (
        <DirectoryError
          error={teams.error}
          retry={() => {
            state.first();
            void teams.refetch();
          }}
        />
      ) : (
        <>
          <p className="workspace-result-count" role="status">
            {teams.data.total} {teams.data.total === 1 ? 'team' : 'teams'}
          </p>
          {!teams.data.teams.length ? (
            <StatusMessage
              title={
                state.search ? 'No matching teams' : 'Room for your first team'
              }
            >
              {state.search
                ? 'Try another team name or description.'
                : 'Teams bring existing workspace members together without changing their roles.'}
            </StatusMessage>
          ) : (
            <div className="collaboration-card-grid">
              {teams.data.teams.map((team) => (
                <article className="collaboration-team-card" key={team.id}>
                  <span className="workspace-icon">
                    <UsersRound size={23} aria-hidden="true" />
                  </span>
                  <h2>
                    <Link to="/teams/$teamId" params={{ teamId: team.id }}>
                      {team.name}
                    </Link>
                  </h2>
                  <p>{team.description || 'No description provided.'}</p>
                  <div className="collaboration-team-footer">
                    <span>
                      {team.memberCount}{' '}
                      {team.memberCount === 1 ? 'member' : 'members'}
                    </span>
                    <Button asChild variant="ghost" size="sm">
                      <Link
                        to="/teams/$teamId"
                        params={{ teamId: team.id }}
                        aria-label={`Open ${team.name}`}
                      >
                        View team
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
          <DirectoryPaging
            state={state}
            nextCursor={teams.data.nextCursor}
            label="Teams"
          />
        </>
      )}
      {create && (
        <TeamFormDialog context={context} close={() => setCreate(false)} />
      )}
    </div>
  );
}
