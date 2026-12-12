import type { ReactNode } from 'react';

/** A titled block on Home with an optional link to the full page. */
export function HomeSection({
  id,
  title,
  link,
  children,
}: {
  id: string;
  title: string;
  link?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="home-section" aria-labelledby={id}>
      <div className="home-section-heading">
        <h2 id={id} tabIndex={-1}>
          {title}
        </h2>
        {link}
      </div>
      {children}
    </section>
  );
}
