import { beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

it('persists an explicit theme choice and restores it in a new session', async () => {
  const { usePreferencesStore } = await import('./preferences-store');
  expect(usePreferencesStore.getState().theme).toBe('system');
  expect(usePreferencesStore.getState().setTheme('dark')).toBe(true);
  vi.resetModules();
  const restored = await import('./preferences-store');
  expect(restored.usePreferencesStore.getState().theme).toBe('dark');
});

it.each([
  'not-json',
  '{"version":2,"theme":"dark","sidebarCollapsed":true}',
  '{"version":1,"theme":"custom","sidebarCollapsed":false}',
])('ignores malformed or incompatible stored preferences (%#)', async (raw) => {
  localStorage.setItem('crm:appearance', raw);
  const { usePreferencesStore } = await import('./preferences-store');
  expect(usePreferencesStore.getState().theme).toBe('system');
  expect(usePreferencesStore.getState().sidebarCollapsed).toBe(false);
});

it('keeps appearance usable in memory when browser storage is blocked', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  const { usePreferencesStore } = await import('./preferences-store');
  expect(usePreferencesStore.getState().storageAvailable).toBe(false);
  expect(usePreferencesStore.getState().setTheme('dark')).toBe(false);
  expect(usePreferencesStore.getState().theme).toBe('dark');
});

it('preserves both preferences when only one is changed', async () => {
  const { usePreferencesStore } = await import('./preferences-store');
  usePreferencesStore.getState().setSidebarCollapsed(true);
  usePreferencesStore.getState().setTheme('light');
  expect(JSON.parse(localStorage.getItem('crm:appearance') ?? '{}')).toEqual({
    version: 1,
    theme: 'light',
    sidebarCollapsed: true,
  });
});

it('accepts valid cross-tab updates, ignores invalid ones, and resets when storage is cleared', async () => {
  const { usePreferencesStore } = await import('./preferences-store');
  usePreferencesStore
    .getState()
    .syncPreferences(
      JSON.stringify({ version: 1, theme: 'dark', sidebarCollapsed: true }),
    );
  expect(usePreferencesStore.getState().theme).toBe('dark');
  usePreferencesStore.getState().syncPreferences('invalid');
  expect(usePreferencesStore.getState().theme).toBe('dark');
  usePreferencesStore.getState().syncPreferences(null);
  expect(usePreferencesStore.getState().theme).toBe('system');
  expect(usePreferencesStore.getState().sidebarCollapsed).toBe(false);
});
