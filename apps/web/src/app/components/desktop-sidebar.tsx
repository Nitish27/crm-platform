import { Button, Tooltip, toast } from '@crm/ui';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { usePreferencesStore } from '../../features/appearance/preferences-store';
import { SidebarContent } from './sidebar-content';

export function DesktopSidebar() {
  const collapsed = usePreferencesStore((state) => state.sidebarCollapsed);
  const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <aside
      className="shell-sidebar"
      data-shell-sidebar
      data-collapsed={collapsed}
      aria-label="Workspace navigation"
    >
      <SidebarContent collapsed={collapsed} />
      <div className="shell-sidebar-bottom">
        <Tooltip label={label}>
          <Button
            variant="ghost"
            size="icon"
            aria-label={label}
            aria-controls="desktop-navigation"
            aria-expanded={!collapsed}
            onClick={() => {
              if (
                !usePreferencesStore.getState().setSidebarCollapsed(!collapsed)
              )
                toast.warning('Sidebar preference is session-only', {
                  description: 'Browser storage is unavailable.',
                });
            }}
          >
            <Icon size={18} aria-hidden="true" />
          </Button>
        </Tooltip>
        <span className="shell-collapse-label">Keep things in focus</span>
      </div>
    </aside>
  );
}
