import { useEffect, useRef } from 'react';
import { useLocation, useRouterState } from '@tanstack/react-router';
import { getPageTitle } from '../navigation';

export function RouteEffects() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const loading = useRouterState({ select: (state) => state.isLoading });
  const previousPath = useRef(pathname);
  useEffect(() => {
    document.title = `${getPageTitle(pathname)} · CRM Platform`;
    if (loading || previousPath.current === pathname) return;
    previousPath.current = pathname;
    const frame = requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('#main h1')?.focus(),
    );
    return () => cancelAnimationFrame(frame);
  }, [pathname, loading]);
  return null;
}
