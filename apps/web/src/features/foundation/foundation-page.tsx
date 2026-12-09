import { Blocks, BookOpen, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { ServiceHealth } from './service-health';

const nextSteps = [
  {
    icon: Blocks,
    title: 'Create your workspace',
    description:
      'A dedicated organization for your team and its relationships.',
  },
  {
    icon: ShieldCheck,
    title: 'Bring your team together',
    description:
      'Create organizations, invite teammates, and choose who can do what.',
  },
  {
    icon: Users,
    title: 'Make space for your work',
    description:
      'Personal settings, workspace preferences, and useful activity history.',
  },
];

export function FoundationPage() {
  return (
    <div className="foundation-page">
      <div className="eyebrow">
        <span className="eyebrow-line" />A NEW BEGINNING
      </div>
      <div className="page-intro">
        <h1 tabIndex={-1}>
          Room for better
          <br />
          <span>relationships.</span>
        </h1>
        <p>
          A thoughtful foundation for your customers, your team,
          <br className="desktop-break" /> and everything you’ll build together.
        </p>
      </div>
      <div className="overview-grid">
        <section className="direction-panel" aria-labelledby="direction-title">
          <span className="section-label">
            <Sparkles size={15} aria-hidden="true" />
            THE ROAD AHEAD
          </span>
          <h2 id="direction-title">
            Good things start
            <br />
            with a solid foundation.
          </h2>
          <p className="direction-description">
            The first chapter is getting the essentials right.
            <br className="desktop-break" /> Here’s what we’re building next.
          </p>
          <ul className="next-steps">
            {nextSteps.map(({ icon: Icon, title, description }) => (
              <li key={title}>
                <span className="step-icon">
                  <Icon size={19} aria-hidden="true" />
                </span>
                <div>
                  <h3>
                    {title}
                    <span className="upcoming">Upcoming</span>
                  </h3>
                  <p>{description}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="scope-note">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>
              Foundation first. Customer records and AI follow in later phases.
            </span>
          </div>
        </section>
        <div className="right-column">
          <ServiceHealth />
          <div className="reference-link">
            <span className="reference-icon">
              <BookOpen size={19} aria-hidden="true" />
            </span>
            <div>
              <h2>Built with clarity.</h2>
              <p>Explore the implemented API operations.</p>
              <a href="/api/docs" target="_blank" rel="noreferrer">
                Open API reference
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
          </div>
        </div>
      </div>
      <footer className="page-footer">
        <span>A little more connected. A lot more possible.</span>
        <span>
          CRM Platform <span aria-hidden="true">·</span> Foundation preview
        </span>
      </footer>
    </div>
  );
}
