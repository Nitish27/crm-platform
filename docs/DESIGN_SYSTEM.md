# Design system

## Direction

Create a quiet, precise workspace inspired by the interaction quality of Linear, Attio, and Stripe. Prefer typography, alignment, useful density, and clear hierarchy over decorative cards or gradients. Brand naming is pending.

Semantic CSS tokens in `apps/web/src/styles.css` define application background, surfaces, foreground, muted foreground, borders, accent, focus, and feedback colors. Tailwind maps to these tokens. Use a 4px spacing rhythm, moderate radii, restrained shadows, and consistent Lucide icons. The initial font stack is local system sans; selecting and self-hosting the final font belongs to milestone 1.2.

## Foundation screen

Milestone 1.1 provides a responsive development entry screen with live API readiness, individual dependency states, retry, and automatic light/dark appearance using the system preference. Status uses text as well as color. No customer records or sales statistics are fabricated. The full application shell, persistent theme preference, command palette, and reusable Radix/shadcn components belong to milestone 1.2.

## Required interaction standards

- Semantic landmarks, visible focus, descriptive labels, and keyboard access.
- At least 16px body text and 14px task-critical labels.
- Accessible status feedback and error messages with a recovery action.
- Respect `prefers-reduced-motion`.
- Design mobile composition intentionally; avoid horizontal page overflow.
- Validate WCAG 2.2 AA contrast when each theme/component is added.
- Use dialogs for short tasks, dedicated pages for complex workflows, and panels for contextual editing.
- Never expose a link to an unimplemented destination.

## Future component acceptance

Each component needs appropriate loading, empty, error, disabled, hover, focus, and success states. The later theme provider must support light/dark/system preferences without flashing. Browser review at desktop and mobile widths is required before claiming a screen visually complete.
