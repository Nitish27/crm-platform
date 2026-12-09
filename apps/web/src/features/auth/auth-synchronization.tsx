import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { authSessionOptions, clearWorkspaceCache } from './api';

export function AuthSynchronization() {
  const auth = useQuery(authSessionOptions);
  const userId = auth.data?.user?.id;
  const previousUserId = useRef(userId);
  const client = useQueryClient();
  useEffect(() => {
    if (previousUserId.current === userId) return;
    previousUserId.current = userId;
    client.removeQueries({ queryKey: ['account'] });
    clearWorkspaceCache();
  }, [userId, client]);
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('crm:auth');
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (event.data !== 'changed') return;
      client.removeQueries({ queryKey: ['account'] });
      clearWorkspaceCache();
      void client.invalidateQueries({ queryKey: authSessionOptions.queryKey });
    };
    return () => channel.close();
  }, [client]);
  return null;
}
