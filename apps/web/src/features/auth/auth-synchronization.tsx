import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { authSessionOptions } from './api';

export function AuthSynchronization() {
  useQuery(authSessionOptions);
  const client = useQueryClient();
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('crm:auth');
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (event.data !== 'changed') return;
      client.removeQueries({ queryKey: ['account'] });
      void client.invalidateQueries({ queryKey: authSessionOptions.queryKey });
    };
    return () => channel.close();
  }, [client]);
  return null;
}
