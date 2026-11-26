import { Blocks, LayoutGrid, Palette } from 'lucide-react';

export const navigationItems = [
  {
    to: '/' as const,
    title: 'Overview',
    command: 'Go to overview',
    icon: LayoutGrid,
  },
  {
    to: '/settings/appearance' as const,
    title: 'Appearance',
    command: 'Go to appearance',
    icon: Palette,
  },
  {
    to: '/design-system' as const,
    title: 'Interface kit',
    command: 'Go to interface kit',
    icon: Blocks,
  },
];

export function getPageTitle(pathname: string) {
  return (
    navigationItems.find((item) => item.to === pathname)?.title ??
    'Page not found'
  );
}
