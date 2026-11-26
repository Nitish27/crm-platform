import { Toaster } from '@crm/ui';
import { usePreferencesStore } from '../../features/appearance/preferences-store';

export function ToastViewport() {
  const theme = usePreferencesStore((state) => state.theme);
  return (
    <Toaster
      theme={theme}
      closeButton
      position="bottom-right"
      toastOptions={{ className: 'app-toast' }}
    />
  );
}
