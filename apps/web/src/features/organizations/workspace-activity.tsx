import { Link } from '@tanstack/react-router';
import type { WorkspaceHome } from '@crm/contracts';
import { useRegionalFormat } from '../settings/use-regional-format';

export function WorkspaceActivity({
  home,
  workspace,
}: {
  home: WorkspaceHome;
  workspace: { timeZone: string; defaultLocale: string };
}) {
  const format = useRegionalFormat(workspace);
  return (
    <section
      className="workspace-card"
      aria-labelledby="workspace-activity-heading"
    >
      <p className="section-eyebrow">ACROSS THIS WORKSPACE</p>
      <h2 id="workspace-activity-heading">Recent activity</h2>
      {!home.activityAvailable ? (
        <p>
          Workspace audit history is available to owners and administrators.
          Your own history is in{' '}
          <Link to="/settings/activity">My activity</Link>.
        </p>
      ) : (
        <>
          {home.activity.length ? (
            <ol className="home-activity">
              {home.activity.map((event) => (
                <li key={event.id}>
                  <strong>{event.actionLabel}</strong>
                  <span>{event.resource.label}</span>
                  <small>
                    {event.actor.name} ·{' '}
                    <time dateTime={event.createdAt}>
                      {format.date(event.createdAt)}
                    </time>
                  </small>
                </li>
              ))}
            </ol>
          ) : (
            <p>No workspace activity yet.</p>
          )}
          <Link className="home-text-link" to="/settings/audit">
            View audit history
          </Link>
        </>
      )}
    </section>
  );
}
