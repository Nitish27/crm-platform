import { Toaster } from '@crm/ui';
import { usePreferencesStore } from '../../features/appearance/preferences-store';

/** Raises messages above the phone shortcuts, which set the height they need. */
const aboveShortcuts = (gap: number) => ({
  bottom: `calc(${gap}px + var(--shortcuts-height, 0px))`,
});

export function ToastViewport() {
  const theme = usePreferencesStore((state) => state.theme);
  return (
    <Toaster
      theme={theme}
      closeButton
      position="bottom-right"
      offset={aboveShortcuts(24)}
      mobileOffset={aboveShortcuts(16)}
      toastOptions={{ className: 'app-toast' }}
    />
  );
}
