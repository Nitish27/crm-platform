import { toast } from '@crm/ui';
import type { ThemePreference } from './preferences';
import { usePreferencesStore } from './preferences-store';

function notifySaved(saved: boolean) {
  if (saved)
    toast.success('Appearance updated', {
      description: 'Saved on this device.',
    });
  else
    toast.warning('Appearance updated for this session', {
      description:
        'Browser storage is unavailable. Changes will reset on reload.',
    });
}

export function changeTheme(theme: ThemePreference) {
  notifySaved(usePreferencesStore.getState().setTheme(theme));
}

export function changeSidebarPreference(collapsed: boolean) {
  notifySaved(usePreferencesStore.getState().setSidebarCollapsed(collapsed));
}
