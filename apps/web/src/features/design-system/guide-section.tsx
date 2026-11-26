import type { ReactNode } from 'react';

export function GuideSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="guide-section" aria-labelledby={`${id}-heading`}>
      <div className="guide-section-header">
        <h2 id={`${id}-heading`}>{title}</h2>
        <p>{description}</p>
      </div>
      {children}
    </section>
  );
}
