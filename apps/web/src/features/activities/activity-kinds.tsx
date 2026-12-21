import { Zap } from 'lucide-react';
import { Avatar } from '@crm/ui';
import type { ActivityKind, ActivityView } from '@crm/contracts';
import { kindIcons } from './activity-display';

/** A square in the type's colour, with its icon. Decorative. */
export function KindMark({
  kind,
  size = 'default',
}: {
  kind: ActivityKind;
  size?: 'sm' | 'default';
}) {
  const Icon = kindIcons[kind];
  return (
    <span className="activity-kind" data-kind={kind} data-size={size}>
      <Icon size={size === 'sm' ? 12 : 15} aria-hidden="true" />
    </span>
  );
}

export function AuthorMark({
  activity,
}: {
  activity: Pick<ActivityView, 'author' | 'source'>;
}) {
  if (activity.source === 'AUTOMATION')
    return (
      <span
        className="ui-avatar activity-automation"
        data-size="sm"
        aria-hidden="true"
      >
        <Zap size={11} aria-hidden="true" />
      </span>
    );
  return <Avatar size="sm" name={activity.author?.name ?? '?'} />;
}
