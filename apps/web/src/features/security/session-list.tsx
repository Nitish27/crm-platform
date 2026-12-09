import type { ActiveSession } from '@crm/contracts';
import { Button } from '@crm/ui';
import { Monitor, Smartphone } from 'lucide-react';

function deviceName(agent: string) {
  const browser = /Edg\//.test(agent)
    ? 'Edge'
    : /Firefox|FxiOS/.test(agent)
      ? 'Firefox'
      : /Chrome|CriOS/.test(agent)
        ? 'Chrome'
        : /Safari/.test(agent)
          ? 'Safari'
          : 'Browser';
  const os = /iPhone|iPad/.test(agent)
    ? 'iOS'
    : /Android/.test(agent)
      ? 'Android'
      : /Windows/.test(agent)
        ? 'Windows'
        : /Macintosh/.test(agent)
          ? 'macOS'
          : /Linux/.test(agent)
            ? 'Linux'
            : '';
  return os ? `${browser} on ${os}` : browser;
}
function date(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}
export function SessionList({
  sessions,
  onRevoke,
}: {
  sessions: ActiveSession[];
  onRevoke: (session: ActiveSession) => void;
}) {
  return (
    <ul className="session-list">
      {sessions.map((session) => {
        const Icon = /iPhone|Android|Mobile/.test(session.userAgent)
          ? Smartphone
          : Monitor;
        return (
          <li key={session.id} className="session-row">
            <span className="session-device-icon">
              <Icon size={21} aria-hidden="true" />
            </span>
            <div className="session-details">
              <div className="session-device-name">
                <h3>{deviceName(session.userAgent)}</h3>
                {session.current && (
                  <span className="session-current">Current session</span>
                )}
              </div>
              <p>
                Signed in{' '}
                <time dateTime={session.createdAt}>
                  {date(session.createdAt)}
                </time>
              </p>
              <p>
                Last activity{' '}
                <time dateTime={session.lastSeenAt}>
                  {date(session.lastSeenAt)}
                </time>
              </p>
              <p>
                Expires{' '}
                <time dateTime={session.expiresAt}>
                  {date(session.expiresAt)}
                </time>
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onRevoke(session)}
              aria-label={
                session.current
                  ? 'Sign out this browser'
                  : `End session on ${deviceName(session.userAgent)}`
              }
            >
              {session.current ? 'Sign out' : 'End session'}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
