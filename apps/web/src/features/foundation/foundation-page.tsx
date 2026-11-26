import {
  Blocks,
  BookOpen,
  ChevronRight,
  LayoutGrid,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { ServiceHealth } from './service-health';

const nextSteps = [
  {
    icon: Blocks,
    title: 'A considered workspace',
    description:
      'A flexible design system, intuitive navigation, and an interface that stays out of your way.',
  },
  {
    icon: ShieldCheck,
    title: 'Secure from the start',
    description:
      'Account security, verified access, and clear boundaries between every organization.',
  },
  {
    icon: Users,
    title: 'Better, together',
    description:
      'Bring your team into one workspace with invitations, roles, and the right permissions.',
  },
];

export function FoundationPage() {
  return (
    <div className="app-frame">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar" aria-label="Workspace navigation">
        <a className="brand" href="/" aria-label="CRM Platform overview">
          <img src="/favicon.svg" alt="" width="34" height="34" />
          <span>
            crm<span className="brand-secondary">platform</span>
          </span>
        </a>
        <div className="workspace-label">YOUR WORKSPACE</div>
        <nav aria-label="Main">
          <a className="nav-item active" href="/" aria-current="page">
            <LayoutGrid size={17} />
            Overview
          </a>
        </nav>
        <div className="sidebar-bottom">
          <span className="foundation-icon">
            <Blocks size={18} />
          </span>
          <div>
            <strong>SaaS foundation</strong>
            <span>Phase 1 · In development</span>
          </div>
        </div>
      </aside>
      <div className="main-frame">
        <header className="topbar">
          <span>
            Workspace <ChevronRight size={14} aria-hidden="true" />{' '}
            <strong>Overview</strong>
          </span>
          <span className="environment-label">Local development</span>
        </header>
        <main id="main" className="main-content">
          <div className="eyebrow">
            <span className="eyebrow-line" />A NEW BEGINNING
          </div>
          <div className="page-intro">
            <h1>
              Room for better
              <br />
              <span>relationships.</span>
            </h1>
            <p>
              A thoughtful foundation for your customers, your team,
              <br className="desktop-break" /> and everything you’ll build
              together.
            </p>
          </div>
          <div className="overview-grid">
            <section
              className="direction-panel"
              aria-labelledby="direction-title"
            >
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
                <br className="desktop-break" /> Here’s what we’re building
                next.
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
                  Foundation first. Customer records and AI follow in later
                  phases.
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
        </main>
      </div>
    </div>
  );
}
