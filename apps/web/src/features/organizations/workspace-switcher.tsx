import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, DropdownMenu, toast } from '@crm/ui';
import {
  Building2,
  Check,
  ChevronsUpDown,
  Plus,
  LayoutGrid,
} from 'lucide-react';
import { authSessionOptions } from '../auth/api';
import { selectOrganization } from './api';
import {
  changeWorkspace,
  useOrganizationDirectory,
  useWorkspaceTransition,
} from './queries';

export function WorkspaceSwitcher() {
  const auth = useQuery(authSessionOptions);
  const directory = useOrganizationDirectory();
  const pending = useWorkspaceTransition((state) => state.pending);
  const navigate = useNavigate();
  const selection = useMutation({
    mutationFn: (id: string) =>
      changeWorkspace(auth.data!.user!.id, () => selectOrganization(id)),
    onSuccess: () => void navigate({ to: '/workspace' }),
    onError: (error) =>
      toast.error('Unable to switch workspace', { description: error.message }),
  });
  if (!auth.data?.user) return <span>Workspace</span>;
  if (directory.isError)
    return (
      <Link to="/workspaces" className="workspace-switcher-fallback">
        Workspaces
      </Link>
    );
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="workspace-switcher-trigger"
          disabled={pending || directory.isPending}
          aria-label="Switch workspace"
        >
          <Building2 size={16} aria-hidden="true" />
          <span>
            {pending
              ? 'Switching…'
              : (directory.data?.activeOrganization?.name ??
                'Choose workspace')}
          </span>
          <ChevronsUpDown size={14} aria-hidden="true" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className="ui-menu workspace-menu"
          align="start"
          sideOffset={10}
        >
          <DropdownMenu.Label className="workspace-menu-label">
            YOUR WORKSPACES
          </DropdownMenu.Label>
          {directory.data?.organizations.map((organization) => (
            <DropdownMenu.Item
              className="ui-menu-item workspace-menu-choice"
              key={organization.id}
              disabled={Boolean(organization.suspendedAt)}
              onSelect={() => selection.mutate(organization.id)}
            >
              <Building2 size={16} aria-hidden="true" />
              <span>
                {organization.name}
                <small>
                  {organization.suspendedAt
                    ? 'Suspended'
                    : organization.membership.role.name}
                </small>
              </span>
              {directory.data.activeOrganization?.id === organization.id && (
                <Check size={16} aria-label="Selected" />
              )}
            </DropdownMenu.Item>
          ))}
          {!directory.data?.organizations.length && (
            <p className="workspace-menu-empty">
              Create a workspace to get started.
            </p>
          )}
          <DropdownMenu.Separator className="account-menu-separator" />
          <DropdownMenu.Item asChild className="ui-menu-item">
            <Link to="/workspaces">
              <LayoutGrid size={16} aria-hidden="true" />
              View all workspaces
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className="ui-menu-item">
            <Link to="/workspaces/new">
              <Plus size={16} aria-hidden="true" />
              Create workspace
            </Link>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
