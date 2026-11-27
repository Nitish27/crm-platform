import { Link } from '@tanstack/react-router';
import { Blocks } from 'lucide-react';
import { Tooltip } from '@crm/ui';
import { useWorkspaceNavigation } from '../../features/collaboration/use-workspace-navigation';

export function SidebarContent({
  collapsed = false,
  onNavigate,
  navId = 'desktop-navigation',
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
  navId?: string;
}) {
  const navigationItems = useWorkspaceNavigation();
  return (
    <>
      <Link
        className="shell-brand"
        to="/"
        aria-label="CRM Platform overview"
        onClick={() => onNavigate?.()}
      >
        <img src="/favicon.svg" alt="" width="32" height="32" />
        <span className="shell-brand-name">
          crm<span>platform</span>
        </span>
      </Link>
      <div className="shell-section-label">WORKSPACE</div>
      <nav id={navId} aria-label="Main" className="shell-navigation">
        {navigationItems.map(({ to, title, icon: Icon }) => {
          const link = (
            <Link
              to={to}
              key={to}
              className="shell-nav-link"
              activeOptions={{ exact: true }}
              activeProps={{ className: 'is-active', 'aria-current': 'page' }}
              aria-label={title}
              onClick={() => onNavigate?.()}
            >
              <Icon size={18} aria-hidden="true" />
              <span className="shell-nav-label">{title}</span>
            </Link>
          );
          return collapsed ? (
            <Tooltip key={to} label={title}>
              {link}
            </Tooltip>
          ) : (
            link
          );
        })}
      </nav>
      <div className="shell-foundation-note">
        <span>
          <Blocks size={18} aria-hidden="true" />
        </span>
        <div>
          <strong>SaaS foundation</strong>
          <p>Phase 1 · In development</p>
        </div>
      </div>
    </>
  );
}
