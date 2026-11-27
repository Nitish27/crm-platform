import { Label, StatusMessage, Switch } from '@crm/ui';
import { Check, SlidersHorizontal } from 'lucide-react';
import { PageHeader } from '../../app/components/page-header';
import { ThemeChoices } from './theme-choices';
import { usePreferencesStore } from './preferences-store';
import { changeSidebarPreference } from './preference-actions';
import { SettingsLayout } from '../settings/settings-layout';
import { AppearanceDefaults } from '../settings/appearance-defaults';

export function AppearancePage() {
  const collapsed = usePreferencesStore((state) => state.sidebarCollapsed);
  const storageAvailable = usePreferencesStore(
    (state) => state.storageAvailable,
  );
  return (
    <SettingsLayout>
      <div className="preferences-page">
        <PageHeader
          eyebrow="MAKE IT YOURS"
          title="Appearance"
          description="A workspace that feels right, in every light."
        />
        <section className="settings-section" aria-labelledby="theme-heading">
          <div className="settings-section-heading">
            <span className="section-icon">
              <SlidersHorizontal size={18} aria-hidden="true" />
            </span>
            <div>
              <h2 id="theme-heading">Color theme</h2>
              <p>Choose a look, or let your workspace follow your device.</p>
            </div>
          </div>
          <ThemeChoices />
        </section>
        <section className="settings-section" aria-labelledby="layout-heading">
          <div className="settings-section-heading">
            <div>
              <h2 id="layout-heading">Workspace layout</h2>
              <p>Keep navigation close, with a little more room to focus.</p>
            </div>
          </div>
          <div className="setting-row">
            <div>
              <Label htmlFor="compact-sidebar">Compact sidebar</Label>
              <p id="compact-description">
                Show navigation icons on larger screens. You can expand it at
                any time.
              </p>
            </div>
            <Switch
              id="compact-sidebar"
              checked={collapsed}
              onCheckedChange={changeSidebarPreference}
              aria-describedby="compact-description"
            />
          </div>
        </section>
        {!storageAvailable ? (
          <StatusMessage tone="warning" title="Browser storage is unavailable">
            Changes apply for this session and will reset on reload.
          </StatusMessage>
        ) : (
          <p className="local-preferences-note">
            <Check size={16} aria-hidden="true" />
            Preferences save automatically on this device.
          </p>
        )}
        <AppearanceDefaults />
      </div>
    </SettingsLayout>
  );
}
