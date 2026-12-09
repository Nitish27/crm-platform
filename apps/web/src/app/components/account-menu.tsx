import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, DropdownMenu, Skeleton, toast } from '@crm/ui';
import { Building2, LogIn, LogOut, ShieldCheck, UserRound } from 'lucide-react';
import { authSessionOptions, logout } from '../../features/auth/api';

export function AccountMenu() {
  const auth = useQuery(authSessionOptions);
  const navigate = useNavigate();
  const signOut = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      void navigate({ to: '/sign-in' });
    },
    onError: (error) =>
      toast.error('Unable to sign out', { description: error.message }),
  });
  if (auth.isPending) return <Skeleton className="account-menu-loading" />;
  if (!auth.data?.user)
    return (
      <Button asChild variant="secondary" size="sm">
        <Link to="/sign-in" aria-label="Sign in">
          <LogIn size={15} aria-hidden="true" />
          <span className="account-signin-label">Sign in</span>
        </Link>
      </Button>
    );
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="secondary" size="icon" aria-label="Account menu">
          <UserRound size={18} aria-hidden="true" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className="ui-menu account-dropdown"
          align="end"
          sideOffset={10}
        >
          <DropdownMenu.Label className="account-menu-identity">
            <strong>{auth.data.user.name}</strong>
            <span>{auth.data.user.email}</span>
          </DropdownMenu.Label>
          <DropdownMenu.Separator className="account-menu-separator" />
          <DropdownMenu.Item asChild className="ui-menu-item">
            <Link to="/workspace">
              <Building2 size={16} aria-hidden="true" />
              Workspace home
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className="ui-menu-item">
            <Link to="/workspaces">
              <Building2 size={16} aria-hidden="true" />
              Your workspaces
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className="ui-menu-item">
            <Link to="/settings/profile">
              <UserRound size={16} aria-hidden="true" />
              Your settings
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className="ui-menu-item">
            <Link to="/settings/security">
              <ShieldCheck size={16} aria-hidden="true" />
              Account security
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className="ui-menu-item"
            disabled={signOut.isPending}
            onSelect={() => signOut.mutate()}
          >
            <LogOut size={16} aria-hidden="true" />
            {signOut.isPending ? 'Signing out…' : 'Sign out'}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
