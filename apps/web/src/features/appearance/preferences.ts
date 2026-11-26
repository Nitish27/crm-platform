export const PREFERENCES_KEY = 'crm:appearance';
export type ThemePreference = 'light' | 'dark' | 'system';
export type Preferences = {
  version: 1;
  theme: ThemePreference;
  sidebarCollapsed: boolean;
};

export const defaultPreferences: Preferences = {
  version: 1,
  theme: 'system',
  sidebarCollapsed: false,
};

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function parsePreferences(raw: string | null): Preferences | null {
  try {
    const value: unknown = JSON.parse(raw ?? 'null');
    if (
      typeof value !== 'object' ||
      value === null ||
      !('version' in value) ||
      value.version !== 1 ||
      !('theme' in value) ||
      !isThemePreference(value.theme) ||
      !('sidebarCollapsed' in value) ||
      typeof value.sidebarCollapsed !== 'boolean'
    )
      return null;
    return {
      version: 1,
      theme: value.theme,
      sidebarCollapsed: value.sidebarCollapsed,
    };
  } catch {
    return null;
  }
}
