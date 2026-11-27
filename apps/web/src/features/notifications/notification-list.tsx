import { notificationViewSchema } from '@crm/contracts';
import type { z } from 'zod';
import { Button } from '@crm/ui';
import { useRegionalFormat } from '../settings/use-regional-format';

type Notification = z.infer<typeof notificationViewSchema>;
export function NotificationList({
  items,
  pending,
  read,
  open,
}: {
  items: Notification[];
  pending: boolean;
  read: (id: string) => void;
  open: (item: Notification) => void;
}) {
  const format = useRegionalFormat();
  if (!items.length)
    return (
      <p className="notification-empty">
        No matching notifications. New team assignments will appear here.
      </p>
    );
  return (
    <ul className="notification-list">
      {items.map((item) => (
        <li key={item.id}>
          <div className="notification-copy">
            <strong>{item.teamName}</strong>
            <p>You were added to this team in {item.organizationName}.</p>
            <time dateTime={item.createdAt}>{format.date(item.createdAt)}</time>
          </div>
          <div className="notification-actions">
            {item.readAt ? (
              <span>Read</span>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => read(item.id)}
              >
                Mark read
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={pending}
              onClick={() => open(item)}
            >
              Open team
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
