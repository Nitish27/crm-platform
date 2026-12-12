import { Link } from '@tanstack/react-router';
import type { Today } from '@crm/contracts';
import { HomeSection } from './home-section';

export function HomeMeetings({
  meetings,
  time,
}: {
  meetings: NonNullable<Today['meetings']>;
  time: (value: string) => string;
}) {
  return (
    <HomeSection
      id="home-meetings"
      title="Meetings today"
      link={<Link to="/integrations">All meetings</Link>}
    >
      {meetings.length ? (
        <ul className="home-meetings">
          {meetings.map(({ id, title, startsAt, contact }) => (
            <li key={id}>
              <time dateTime={startsAt}>{time(startsAt)}</time>
              <div>
                <strong>{title}</strong>
                {contact && (
                  <Link
                    to="/contacts/$contactId"
                    params={{ contactId: contact.id }}
                  >
                    {contact.name}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="home-empty">No meetings today.</p>
      )}
    </HomeSection>
  );
}
