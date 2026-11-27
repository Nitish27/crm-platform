import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { authSessionOptions } from '../auth/api';
import { usePreferencesStore } from '../appearance/preferences-store';
import { refreshSettings, useAccountSettings } from './queries';

export function SettingsSynchronization() {
  const auth = useQuery(authSessionOptions);
  const settings = useAccountSettings();
  const applied = useRef('');
  const userId = auth.data?.user?.id;
  const sessionId = auth.data?.session?.id;
  const preferences = settings.data?.preferences;
  useEffect(() => {
    if (!userId) {
      applied.current = '';
      return;
    }
    if (!preferences?.appearanceSavedAt) return;
    const signature = `${userId}:${sessionId}:${preferences.appearanceSavedAt}`;
    if (applied.current === signature) return;
    applied.current = signature;
    const store = usePreferencesStore.getState();
    store.setTheme(preferences.theme);
    store.setSidebarCollapsed(preferences.sidebarCollapsed);
  }, [userId, sessionId, preferences]);
  useEffect(() => {
    if (!userId || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('crm:settings');
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (event.data === 'changed') refreshSettings();
    };
    return () => channel.close();
  }, [userId]);
  return null;
}
