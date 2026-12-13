import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Avatar,
  Button,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
  toast,
} from '@crm/ui';
import {
  Check,
  ChevronsUpDown,
  LayoutGrid,
  Plus,
  ServerCog,
} from 'lucide-react';
import { authSessionOptions } from '../auth/api';
import { usePlatformRole } from '../platform/platform-api';
import { selectOrganization } from './api';
import {
  changeWorkspace,
  useOrganizationDirectory,
  useWorkspaceTransition,
} from './queries';

/** Switches workspace and reaches everything that sits above a single one. */
export function WorkspaceSwitcher({ compact = false }: { compact?: boolean }) {
  const auth = useQuery(authSessionOptions);
  const directory = useOrganizationDirectory();
  const pending = useWorkspaceTransition((state) => state.pending);
  const platform = usePlatformRole();
  const navigate = useNavigate();
  const selection = useMutation({
    mutationFn: (id: string) =>
      changeWorkspace(auth.data!.user!.id, () => selectOrganization(id)),
    onSuccess: () => void navigate({ to: '/workspace' }),
    onError: (error) =>
      toast.error('Unable to switch workspace', { description: error.message }),
  });
  if (!auth.data?.user) return null;
  if (directory.isError)
    return (
      <Link to="/workspaces" className="workspace-switcher-fallback">
        Workspaces
      </Link>
    );
  const active = directory.data?.activeOrganization;
  const name = pending ? 'Switching…' : (active?.name ?? 'Choose workspace');
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button
          variant="ghost"
          className="workspace-switcher-trigger"
          data-compact={compact}
          disabled={pending || directory.isPending}
          aria-label={`Switch workspace, ${name}`}
        >
          <Avatar
            className="workspace-mark"
            name={active?.name ?? 'Workspace'}
          />
          <span>{name}</span>
          <ChevronsUpDown size={15} aria-hidden="true" />
        </Button>
      </MenuTrigger>
      <MenuContent className="workspace-menu" align="start">
        <MenuLabel>Your workspaces</MenuLabel>
        {directory.data?.organizations.map((organization) => (
          <MenuItem
            className="workspace-menu-choice"
            key={organization.id}
            disabled={Boolean(organization.suspendedAt)}
            onSelect={() => selection.mutate(organization.id)}
          >
            <Avatar
              className="workspace-mark"
              size="sm"
              name={organization.name}
            />
            <span>
              {organization.name}
              <small>
                {organization.suspendedAt
                  ? 'Suspended'
                  : organization.membership.role.name}
              </small>
            </span>
            {active?.id === organization.id && (
              <Check size={16} aria-label="Selected" />
            )}
          </MenuItem>
        ))}
        {!directory.data?.organizations.length && (
          <p className="workspace-menu-empty">
            Create a workspace to get started.
          </p>
        )}
        <MenuSeparator />
        <MenuItem asChild>
          <Link to="/workspaces">
            <LayoutGrid size={16} aria-hidden="true" />
            View all workspaces
          </Link>
        </MenuItem>
        <MenuItem asChild>
          <Link to="/workspaces/new">
            <Plus size={16} aria-hidden="true" />
            Create workspace
          </Link>
        </MenuItem>
        {platform.data?.role && (
          <MenuItem asChild>
            <Link to="/platform">
              <ServerCog size={16} aria-hidden="true" />
              Platform administration
            </Link>
          </MenuItem>
        )}
      </MenuContent>
    </Menu>
  );
}
