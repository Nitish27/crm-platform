# Design system

## Direction

Create a quiet, precise workspace inspired by the interaction quality of Linear, Attio, and Stripe. Prefer typography, alignment, useful density, and clear hierarchy. Brand naming is pending. Milestone 1.2 delivers a shared system and application shell; the Overview retains real service diagnostics while customer workspace flows remain pending.

## Tokens and typography

`packages/ui/src/styles.css` is the token source and shared component stylesheet. `apps/web/src/styles.css` imports it, maps Tailwind tokens, and loads scoped shell/layout/feature styles. Light tokens are the default; `:root[data-theme='dark']` provides explicit dark values.

| Purpose             | Tokens                                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Surfaces            | `--background`, `--surface`, `--elevated`, `--sidebar`, `--muted-surface`                                        |
| Text                | `--foreground`, `--secondary-foreground`, `--muted`, `--primary-foreground`                                      |
| Interaction         | `--border`, `--input`, `--hover`, `--accent`, `--accent-subtle`, `--focus`                                       |
| Feedback            | `--success`, `--warning`, `--error`, `--info`, and matching `-subtle` values                                     |
| Data visualization  | `--chart-1` through `--chart-5`                                                                                  |
| Geometry and motion | `--space-unit`, `--radius-sm`, `--radius`, `--radius-lg`, `--shadow-sm`, `--shadow-overlay`, `--motion-duration` |

Geist Variable is self-hosted through `@fontsource-variable/geist`; no remote font request is required. The supplied license is at `apps/web/public/fonts/geist-LICENSE.txt`. Use the four-pixel spacing rhythm, 16px body text, at least 14px task labels, consistent Lucide icons, and semantic colors. Keep task status understandable through text as well as color. Reduced-motion preferences disable nonessential animation.

## Shared components

Import components from `@crm/ui`. Locally owned shadcn-style source lives in `packages/ui/src/components`, with Radix providing keyboard, focus, and portal behavior. `components.json` records the local ownership convention. Match existing semantic classes when adding components.

Available primitives include Button, Input/Label, Dialog/Sheet, Tooltip, RadioGroup, Switch, Skeleton, StatusMessage, and EmptyState. The package also exports cmdk Command, Radix DropdownMenu, Sonner Toaster/toast, and `cn`. Button variants are `default` (primary), `secondary`, `ghost`, and `destructive`; sizes are `default`, `sm`, and `icon`. Buttons default to `type="button"`; forms must request submit explicitly. Use `asChild` for a navigational link.

```tsx
import { Button, StatusMessage } from '@crm/ui';

<StatusMessage title="Preferences saved">
  Your appearance choice is available on this device.
</StatusMessage>;
<Button variant="secondary" onClick={retry}>
  Try again
</Button>;
```

Label every field and icon-only control. Dialogs need a title, description, and sensible initial focus; use the shared portal content. Loading, empty, recoverable error, disabled, and success states have working examples in the interface kit. Toasts describe the action actually completed.

## Appearance and persistence

The Appearance page saves immediately. `features/appearance/preferences.ts` validates and whitelists the versioned `crm:appearance` browser value:

```json
{ "version": 1, "theme": "system", "sidebarCollapsed": false }
```

Supported choices are `light`, `dark`, and `system`. Invalid, corrupt, or future-version data falls back to system theme and expanded navigation. The blocking `public/theme-init.js` resolves the initial theme before application modules run; `ThemeProvider` keeps the document theme, color scheme, and theme-color metadata current. Its validation must stay consistent with the preference parser.

The Zustand store preserves both preferences on updates and synchronizes storage changes/clears across same-origin tabs. System mode follows media-query changes. Blocked storage keeps the controls usable in memory and reports that changes last for the session. These are device-local visual preferences, with no identity, organization, permission, or server state.

## Shell and routes

`AppShell` provides the skip link, main landmark, topbar, breadcrumbs, sidebar, and command dialog. Navigation shows only functional destinations: `/` (Overview), `/settings/appearance` (Appearance), and `/design-system` (Interface kit). Page transitions update the document title and focus the new heading. Route loading, failure with retry/reload, and unknown-location recovery have explicit states.

At widths below 900px, navigation becomes a modal sheet with focus trapping and Escape/close behavior. Desktop navigation supports a persistent compact mode with tooltips. Crossing into desktop closes the sheet. Opening commands from the sheet and navigating between pages preserve sensible focus ownership.

Cmd+K or Ctrl+K toggles the lazy-loaded command palette. Search filters real page and theme actions; arrow keys select, Enter activates, and Escape closes. The palette traps focus, restores its trigger, and displays an empty result state. Mobile navigation and dialogs render through portals.

`AuthLayout` is a reusable branded/content frame with responsive mobile composition. Sign-in/up, verification/resend, password recovery, and two-step workspace creation use it, with an additional labeled preview inside the Interface kit. Forms use shared fields, password visibility, autocomplete, Zod/React Hook Form validation, real pending/success/error states, and heading focus after confirmation. The account menu and protected security page show actual account/session state.

The signed-in shell adds workspace home and a real workspace menu. The menu uses a Radix portal with nonmodal keyboard behavior, selected indicators, bounded membership choices, and links to all workspaces/creation. Highlighted secondary text inherits the readable foreground. The directory has actual search/paging and empty/error states; the summary shows only real organization data and initial completed checks. Onboarding retains its in-memory draft across review/back and context refreshes. Notifications, invitations and permission-aware feature navigation remain pending.

## Verification and future acceptance

Behavioral and browser tests cover persistence, pre-paint theming with app modules blocked, system preference changes, cross-tab/clear events, corrupt/blocked storage, keyboard actions, focus traps/restoration, route failure recovery, and real health loading/retry. The same 64 desktop/mobile Chromium cases pass against development and the production web build, including real Mailpit-backed account flows, session revocation, password confirmation, same-page email links, and cross-tab sign-out.

Axe checks find no violations in tested WCAG A/AA rules across foundation/account surfaces in both themes and tested overlays. Screenshots were inspected on desktop/mobile, including real authentication/security pages, password confirmation, the authentication preview, command palette, and 320px navigation. Foundation reflow is checked at 320px, 640px (200% equivalent viewport), and 768px; account pages/security also pass 320px checks. Native browser zoom and manual VoiceOver/NVDA checks have not been performed; automated scans do not establish complete accessibility conformance.

For future features, continue semantic landmarks, visible focus, descriptive labels, adequate contrast, reduced motion, responsive composition, and complete feedback states. Use dialogs for short tasks, dedicated pages for complex workflows, and panels for contextual editing. Expose navigation when the destination actually works.
