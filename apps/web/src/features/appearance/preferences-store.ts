import { create } from 'zustand';
import {
  defaultPreferences,
  parsePreferences,
  PREFERENCES_KEY,
  type Preferences,
  type ThemePreference,
} from './preferences';

type PreferencesState = Preferences & {
  storageAvailable: boolean;
  setTheme: (theme: ThemePreference) => boolean;
  setSidebarCollapsed: (collapsed: boolean) => boolean;
  syncPreferences: (raw: string | null) => void;
};

function readPreferences() {
  try {
    return {
      ...(parsePreferences(localStorage.getItem(PREFERENCES_KEY)) ??
        defaultPreferences),
      storageAvailable: true,
    };
  } catch {
    return { ...defaultPreferences, storageAvailable: false };
  }
}

function savePreferences(preferences: Preferences): boolean {
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
    return true;
  } catch {
    return false;
  }
}

export const usePreferencesStore = create<PreferencesState>((set, get) => {
  const update = (changes: Partial<Preferences>): boolean => {
    const current = get();
    const preferences: Preferences = {
      version: 1,
      theme: current.theme,
      sidebarCollapsed: current.sidebarCollapsed,
      ...changes,
    };
    const storageAvailable = savePreferences(preferences);
    set({ ...preferences, storageAvailable });
    return storageAvailable;
  };
  return {
    ...readPreferences(),
    setTheme: (theme) => update({ theme }),
    setSidebarCollapsed: (sidebarCollapsed) => update({ sidebarCollapsed }),
    syncPreferences: (raw) => {
      const preferences =
        raw === null ? defaultPreferences : parsePreferences(raw);
      if (preferences) set(preferences);
    },
  };
});
