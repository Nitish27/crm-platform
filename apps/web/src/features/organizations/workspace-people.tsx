import { Link } from '@tanstack/react-router';
import type { WorkspaceHome } from '@crm/contracts';

export function WorkspacePeople({ home }: { home: WorkspaceHome }) {
  return (
    <section
      className="workspace-card"
      aria-labelledby="workspace-people-heading"
    >
      <p className="section-eyebrow">THE PEOPLE HERE</p>
      <h2 id="workspace-people-heading">Working together</h2>
      {home.memberCount === null ? (
        <p>Your role does not include the member directory.</p>
      ) : (
        <>
          <ul className="home-people">
            {home.people.map((person) => (
              <li key={person.id}>
                <span className="home-person-avatar" aria-hidden="true">
                  {Array.from(person.name)[0]?.toUpperCase()}
                </span>
                <strong>{person.name}</strong>
                <span>{person.role}</span>
              </li>
            ))}
          </ul>
          <Link className="home-text-link" to="/members">
            View all {home.memberCount} members
          </Link>
        </>
      )}
    </section>
  );
}
