import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Bell } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@crm/ui';
import { authSessionOptions } from '../auth/api';
import { AuthFeedback } from '../auth/auth-feedback';
import { useDirectoryState } from '../collaboration/directory-state';
import {
  DirectoryError,
  DirectoryPaging,
  DirectorySearch,
} from '../collaboration/directory-controls';
import { changeWorkspace } from '../organizations/queries';
import { selectOrganization } from '../organizations/api';
import { currentAccount } from '../settings/queries';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { markNotificationRead, notificationOptions } from './api';
import { NotificationList } from './notification-list';

export function NotificationCenter() {
  const auth = useQuery(authSessionOptions);
  return auth.data?.user ? (
    <AccountNotifications key={auth.data.user.id} userId={auth.data.user.id} />
  ) : null;
}
function AccountNotifications({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const badge = useQuery({
    ...notificationOptions(userId),
    refetchInterval: 60000,
  });
  const unread = badge.data?.unreadCount ?? 0;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="notification-trigger"
          aria-label={
            unread ? `Notifications, ${unread} unread` : 'Notifications'
          }
        >
          <Bell size={18} aria-hidden="true" />
          {unread > 0 && (
            <span className="notification-dot" aria-hidden="true" />
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="notification-dialog">
        <DialogTitle className="ui-dialog-title">Notifications</DialogTitle>
        <DialogDescription className="ui-dialog-description">
          Team assignments across your workspaces. Manage optional alerts in
          Preferences.
        </DialogDescription>
        <NotificationContent userId={userId} close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
function NotificationContent({
  userId,
  close,
}: {
  userId: string;
  close: () => void;
}) {
  const state = useDirectoryState();
  const query = useQuery(
    notificationOptions(userId, state.search, state.cursor),
  );
  const client = useQueryClient();
  const navigate = useNavigate();
  const mark = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      if (currentAccount(userId))
        void client.invalidateQueries({
          queryKey: ['account', userId, 'notifications'],
        });
    },
  });
  const select = useMutation({
    mutationFn: ({
      organizationId,
    }: {
      organizationId: string;
      teamId: string;
    }) => changeWorkspace(userId, () => selectOrganization(organizationId)),
    onSuccess: async (_, item) => {
      if (!currentAccount(userId)) return;
      close();
      await navigate({ to: '/teams/$teamId', params: { teamId: item.teamId } });
    },
  });
  return (
    <div className="notification-content">
      <DirectorySearch
        id="notification-search"
        label="Search notifications"
        state={state}
      />
      <AuthFeedback error={mark.error ?? select.error} />
      {query.isPending ? (
        <PageSkeleton />
      ) : query.isError ? (
        <DirectoryError
          error={query.error}
          retry={() => void query.refetch()}
        />
      ) : (
        <>
          <NotificationList
            items={query.data.notifications}
            pending={mark.isPending || select.isPending}
            read={(id) => mark.mutate(id)}
            open={(item) => select.mutate(item)}
          />
          <DirectoryPaging
            state={state}
            nextCursor={query.data.nextCursor}
            label="Notifications"
          />
        </>
      )}
    </div>
  );
}
