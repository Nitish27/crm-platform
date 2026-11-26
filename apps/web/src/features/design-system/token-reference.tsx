import { useRef, useState } from 'react';
import { Button, EmptyState, Input, Label } from '@crm/ui';
import { GuideSection } from './guide-section';

const tokens = [
  { label: 'Background', variable: '--background' },
  { label: 'Surface', variable: '--surface' },
  { label: 'Elevated surface', variable: '--elevated' },
  { label: 'Sidebar', variable: '--sidebar' },
  { label: 'Primary text', variable: '--foreground' },
  { label: 'Secondary text', variable: '--secondary-foreground' },
  { label: 'Muted text', variable: '--muted' },
  { label: 'Border', variable: '--border' },
  { label: 'Hover', variable: '--hover' },
  { label: 'Accent', variable: '--accent' },
  { label: 'Active surface', variable: '--accent-subtle' },
  { label: 'Focus', variable: '--focus' },
  { label: 'Success', variable: '--success' },
  { label: 'Warning', variable: '--warning' },
  { label: 'Error', variable: '--error' },
  { label: 'Information', variable: '--info' },
  { label: 'Chart 1', variable: '--chart-1' },
  { label: 'Chart 2', variable: '--chart-2' },
  { label: 'Chart 3', variable: '--chart-3' },
  { label: 'Chart 4', variable: '--chart-4' },
  { label: 'Chart 5', variable: '--chart-5' },
];

export function TokenReference() {
  const [filter, setFilter] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const matches = tokens.filter((token) =>
    `${token.label} ${token.variable}`
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  return (
    <GuideSection
      id="tokens"
      title="A shared visual language"
      description="Semantic colors adapt to your appearance choice. Use the token, rather than a fixed color."
    >
      <div className="token-filter">
        <Label htmlFor="token-filter">Filter tokens</Label>
        <Input
          ref={input}
          id="token-filter"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Try accent, surface, or chart…"
        />
      </div>
      {matches.length ? (
        <ul className="token-grid">
          {matches.map((token) => (
            <li key={token.variable}>
              <span
                className="token-swatch"
                style={{ background: `var(${token.variable})` }}
                aria-hidden="true"
              />
              <div>
                <span>{token.label}</span>
                <code>{token.variable}</code>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title="No matching tokens"
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setFilter('');
                input.current?.focus();
              }}
            >
              Clear filter
            </Button>
          }
        >
          Try a different name, such as accent or surface.
        </EmptyState>
      )}
    </GuideSection>
  );
}
