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
  Skeleton,
  toast,
} from '@crm/ui';
import { LogIn, LogOut, Palette, ShieldCheck, UserRound } from 'lucide-react';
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
    <Menu>
      <MenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="account-menu-trigger"
          aria-label="Account menu"
        >
          <Avatar name={auth.data.user.name} />
        </Button>
      </MenuTrigger>
      <MenuContent className="account-dropdown" align="end">
        <MenuLabel className="account-menu-identity">
          <strong>{auth.data.user.name}</strong>
          <span>{auth.data.user.email}</span>
        </MenuLabel>
        <MenuSeparator />
        <MenuItem asChild>
          <Link to="/settings/profile">
            <UserRound size={16} aria-hidden="true" />
            Your settings
          </Link>
        </MenuItem>
        <MenuItem asChild>
          <Link to="/settings/security">
            <ShieldCheck size={16} aria-hidden="true" />
            Account security
          </Link>
        </MenuItem>
        <MenuItem asChild>
          <Link to="/settings/appearance">
            <Palette size={16} aria-hidden="true" />
            Appearance
          </Link>
        </MenuItem>
        <MenuSeparator />
        <MenuItem
          disabled={signOut.isPending}
          onSelect={() => signOut.mutate()}
        >
          <LogOut size={16} aria-hidden="true" />
          {signOut.isPending ? 'Signing out…' : 'Sign out'}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
