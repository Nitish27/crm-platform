import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';

export function AuthLayout({
  title,
  description,
  children,
  preview = false,
}: {
  title: string;
  description: string;
  children: ReactNode;
  preview?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const previousTitle = useRef(title);
  useEffect(() => {
    if (!preview && previousTitle.current !== title) heading.current?.focus();
    previousTitle.current = title;
  }, [title, preview]);
  const Heading = preview ? 'h3' : 'h1';
  return (
    <div className={`auth-layout ${preview ? 'auth-layout-preview' : ''}`}>
      <div className="auth-brand-panel">
        <Link to="/" className="shell-brand" aria-label="CRM Platform overview">
          <img src="/favicon.svg" width="32" height="32" alt="" />
          <span className="shell-brand-name">
            crm<span>platform</span>
          </span>
        </Link>
        <div className="auth-brand-story">
          <p className="auth-eyebrow">EVERY CONNECTION COUNTS</p>
          <p className="auth-brand-title">
            Bring every relationship into focus.
          </p>
          <p className="auth-brand-description">
            Your customers. Your team. One workspace.
          </p>
          <svg
            className="auth-connections"
            viewBox="0 0 300 115"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M20 86C82 86 85 24 150 24s70 62 130 62M20 24c60 0 68 62 130 62s71-62 130-62"
              stroke="currentColor"
              strokeWidth="1.5"
              opacity=".35"
            />
            <circle cx="20" cy="86" r="6" fill="currentColor" opacity=".4" />
            <circle cx="150" cy="24" r="9" fill="currentColor" />
            <circle cx="280" cy="86" r="6" fill="currentColor" opacity=".4" />
            <circle cx="20" cy="24" r="5" fill="currentColor" opacity=".25" />
            <circle cx="150" cy="86" r="7" fill="currentColor" opacity=".55" />
            <circle cx="280" cy="24" r="5" fill="currentColor" opacity=".25" />
          </svg>
        </div>
        <p className="auth-brand-footer">
          A little more connected. A lot more possible.
        </p>
      </div>
      <div className="auth-content-panel">
        <div className="auth-form-frame">
          {!preview && (
            <Link to="/" className="auth-mobile-brand">
              <img src="/favicon.svg" width="28" height="28" alt="" />
              CRM Platform
            </Link>
          )}
          <Heading ref={heading} tabIndex={preview ? undefined : -1}>
            {title}
          </Heading>
          <p className="auth-description">{description}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
