import { useLayoutEffect, type ReactNode } from 'react';
import { PREFERENCES_KEY } from './preferences';
import { usePreferencesStore } from './preferences-store';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = usePreferencesStore((state) => state.theme);
  useLayoutEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved =
        theme === 'system' ? (media.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = resolved;
      document.documentElement.style.colorScheme = resolved;
      const background = getComputedStyle(document.documentElement)
        .getPropertyValue('--background')
        .trim();
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', background);
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
  useLayoutEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === PREFERENCES_KEY || event.key === null)
        usePreferencesStore.getState().syncPreferences(event.newValue);
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  return children;
}
