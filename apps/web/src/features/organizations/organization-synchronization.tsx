import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { authSessionOptions } from '../auth/api';
import { changeWorkspace } from './queries';

export function OrganizationSynchronization() {
  const auth = useQuery(authSessionOptions);
  const userId = auth.data?.user?.id;
  useEffect(() => {
    if (!userId || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('crm:workspace');
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (event.data === 'changed')
        void changeWorkspace(userId, () => Promise.resolve(), false);
    };
    return () => channel.close();
  }, [userId]);
  return null;
}
