import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, Input, Label, StatusMessage } from '@crm/ui';
import { Building2, Check, Plus, Search, ArrowRight } from 'lucide-react';
import type { AccountUser } from '@crm/contracts';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { WorkspaceAccess } from './workspace-access';
import {
  changeWorkspace,
  organizationsOptions,
  useWorkspaceTransition,
} from './queries';
import { selectOrganization } from './api';
import { AuthFeedback } from '../auth/auth-feedback';

export function WorkspacesPage() {
  return (
    <WorkspaceAccess>
      {({ user }) => <DirectoryContent key={user.id} user={user} />}
    </WorkspaceAccess>
  );
}
function DirectoryContent({ user }: { user: AccountUser }) {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const pending = useWorkspaceTransition((state) => state.pending);
  const directory = useQuery({
    ...organizationsOptions(user.id, search, cursors.at(-1)),
    enabled: !pending,
  });
  const action = useMutation({
    mutationFn: (id: string) =>
      changeWorkspace(user.id, () => selectOrganization(id)),
    onSuccess: () => void navigate({ to: '/workspace' }),
  });
  return (
    <div className="workspace-page">
      <PageHeader
        eyebrow="YOUR CONNECTED SPACES"
        title="Your workspaces"
        description="Choose a workspace or start something new."
        actions={
          <Button asChild>
            <Link to="/workspaces/new">
              <Plus size={16} aria-hidden="true" />
              Create workspace
            </Link>
          </Button>
        }
      />
      <form
        className="workspace-search"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(input.trim());
          setCursors([undefined]);
        }}
      >
        <Label htmlFor="workspace-search">Search workspaces</Label>
        <div>
          <Input
            id="workspace-search"
            placeholder="Search by name or identifier"
            maxLength={100}
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <Button type="submit" variant="secondary">
            <Search size={16} aria-hidden="true" />
            Search
          </Button>
        </div>
      </form>
      <AuthFeedback error={action.error} />
      {directory.isPending ? (
        <PageSkeleton />
      ) : directory.isError ? (
        <StatusMessage
          tone="error"
          title="Unable to load workspaces"
          action={
            <Button
              onClick={() => {
                setCursors([undefined]);
                void directory.refetch();
              }}
            >
              Try again
            </Button>
          }
        >
          {directory.error.message}
        </StatusMessage>
      ) : (
        <>
          <p className="workspace-result-count" role="status">
            {directory.data.total}{' '}
            {directory.data.total === 1 ? 'workspace' : 'workspaces'}
            {search ? ` matching “${search}”` : ''}
          </p>
          {!directory.data.organizations.length ? (
            <section className="workspace-empty">
              <span className="workspace-icon">
                <Building2 size={27} aria-hidden="true" />
              </span>
              <h2>
                {search
                  ? 'No matching workspaces'
                  : 'Your first workspace starts here.'}
              </h2>
              <p>
                {search
                  ? 'Try another name or identifier.'
                  : 'Create a shared space for your team and its relationships.'}
              </p>
              {!search && (
                <Button asChild>
                  <Link to="/onboarding">
                    Create your first workspace
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </Button>
              )}
            </section>
          ) : (
            <ul
              className="workspace-directory"
              aria-label="Workspace memberships"
            >
              {directory.data.organizations.map((organization) => (
                <li key={organization.id}>
                  <span className="workspace-icon">
                    <Building2 size={21} aria-hidden="true" />
                  </span>
                  <div className="workspace-directory-identity">
                    <h2>{organization.name}</h2>
                    <p>{organization.slug}</p>
                  </div>
                  <span className="workspace-role">
                    {organization.membership.role.name}
                  </span>
                  {organization.suspendedAt ? (
                    <span className="workspace-role">Suspended</span>
                  ) : directory.data.activeOrganization?.id ===
                    organization.id ? (
                    <span className="workspace-selected">
                      <Check size={15} aria-hidden="true" />
                      Selected
                    </span>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={pending}
                      onClick={() => action.mutate(organization.id)}
                      aria-label={`Open ${organization.name}`}
                    >
                      Open
                      <ArrowRight size={15} aria-hidden="true" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <nav className="workspace-pagination" aria-label="Workspace pages">
            <Button
              variant="secondary"
              disabled={cursors.length === 1}
              onClick={() => setCursors((previous) => previous.slice(0, -1))}
            >
              Previous
            </Button>
            <span>Page {cursors.length}</span>
            <Button
              variant="secondary"
              disabled={!directory.data.nextCursor}
              onClick={() =>
                setCursors((previous) => [
                  ...previous,
                  directory.data.nextCursor ?? undefined,
                ])
              }
            >
              Next
            </Button>
          </nav>
        </>
      )}
    </div>
  );
}
