# Design system

## Direction

Create a quiet, precise workspace inspired by the interaction quality of Linear, Attio, and Stripe. Prefer typography, alignment, useful density, and clear hierarchy. Brand naming is pending. Milestone 1.2 delivers the shared system/shell; subsequent milestones add real account, workspace and collaboration flows. Overview retains real service diagnostics; CRM remains pending.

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

Every form control, table, status label and person row in `apps/web` comes from this package. ESLint rejects hand-built selects, text areas, checkboxes, date inputs and tables there. If a control is missing, add it to `packages/ui` with an example in the Interface kit (`/design-system`), then use it.

| Need                       | Use                                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Text, number, password     | `TextField`                                                                                                                                            |
| Long text                  | `TextareaField`                                                                                                                                        |
| A short, fixed list        | `SelectField` with `options` and an optional `placeholder`                                                                                             |
| A long or server-side list | `ComboboxField`; pass `search` and `onSearchChange` to search on the server, with `useSearchInput` for pacing                                          |
| A date, or a date and time | `DateField`, adding `time` for both. Values stay plain `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm` strings                                                      |
| Yes or no                  | `CheckboxField` in forms, `Switch` for a setting                                                                                                       |
| Any other control          | Wrap exactly one control in `Field`                                                                                                                    |
| Lists of records           | `TableContainer` (named scroll region) with `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHead`, `TableCell`                                  |
| Sections of one page       | `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent`                                                                                                       |
| Status or role             | `Badge` with a `tone`                                                                                                                                  |
| People                     | `Person`, or `Avatar` beside a visible name                                                                                                            |
| Action menus               | `Menu`, `MenuTrigger`, `MenuContent`, `MenuItem`, `MenuRadioGroup`, `MenuRadioItem`, `MenuLabel`, `MenuSeparator`                                      |
| Floating content           | `Popover`, `PopoverTrigger`, `PopoverContent`                                                                                                          |
| A few ways to see one view | `Segmented`, such as Value or Deals                                                                                                                    |
| Quick filters above a list | `FilterChip`, with `pressed` and an optional `count`                                                                                                   |
| An explanation on demand   | `InfoTip`; opens on click, so it also works by touch                                                                                                   |
| A panel beside the page    | `SheetContent` with `side="right"`, using `ui-sheet-header`, `ui-sheet-body` and `ui-sheet-footer`; put `ui-sheet-form` around the last two for a form |
| Values over time           | `TimeChart`, or `Sparkline` beside a number                                                                                                            |
| Ranked or ordered amounts  | `BarList`                                                                                                                                              |
| Progress toward a goal     | `ProgressBar`                                                                                                                                          |

The `*Field` components take `label`, `hint`, `error` and `optional`, and connect them to the control for assistive technology. `SelectField`, `TextField`, `TextareaField`, `DateField` and `CheckboxField` use native controls, so they work with React Hook Form's `register`. `ComboboxField` is a button, so bind it with `useController`; `TimeZoneField` is an example. The calendar code loads the first time a calendar opens.

Pass `flush` to `TableContainer` when the table runs to the edges of its panel; set `--table-inset` on the panel to align the cells with its padding.

Styles are in `controls.css` (fields), `data-display.css` (tables, tabs, badges, avatars) and `charts.css` (charts and bars). Do not restyle these controls in a feature stylesheet; feature styles only place them.

The package also provides Button, Input/Label, Dialog/Sheet, Tooltip, RadioGroup, Switch, Skeleton, StatusMessage, and EmptyState, and exports cmdk Command, Sonner Toaster/toast, and `cn`. Button variants are `default` (primary), `secondary`, `ghost`, and `destructive`; sizes are `default`, `sm`, and `icon`. Buttons default to `type="button"`; forms must request submit explicitly. Use `asChild` for a navigational link.

```tsx
import { Button, StatusMessage } from '@crm/ui';

<StatusMessage title="Preferences saved">
  Your appearance choice is available on this device.
</StatusMessage>;
<Button variant="secondary" onClick={retry}>
  Try again
</Button>;
```

`Menu` leaves the page behind it interactive and readable by assistive technology. Pass `modal` only when a menu must block the page.

Label every field and icon-only control. Dialogs need a title, description, and sensible initial focus; use the shared portal content. Loading, empty, recoverable error, disabled, and success states have working examples in the interface kit. Toasts describe the action actually completed.

### Charts

`TimeChart` takes `points` and one to three `series`. A series has a `tone` that gives its meaning, and the color follows from it:

| Tone      | Meaning                  | Token             | Look        |
| --------- | ------------------------ | ----------------- | ----------- |
| `current` | The period being read    | `--chart-current` | Accent      |
| `compare` | What it is compared with | `--chart-compare` | Gray        |
| `target`  | The goal                 | `--chart-target`  | Dashed line |

`--chart-expected`, a lighter accent, marks value that is expected but not yet won in `ProgressBar` and `BarList`.

The chart is one tab stop. Arrow keys, Home and End read each point aloud, Enter opens its records when `onSelect` is given, and **Table** shows the same numbers. A `null` value leaves a gap; a zero does not. Keep one unit for each chart, because it has a single axis.

`Sparkline`, the bars of a `BarList` and `ProgressBar` are visual aids. Always give the value in text beside them.

`--chart-1` through `--chart-5` are older categorical tokens. Some neighboring pairs are hard to tell apart with a color vision deficiency, so check and adjust them before using them to separate categories.

## Appearance and persistence

The Appearance page saves immediately. `features/appearance/preferences.ts` validates and whitelists the versioned `crm:appearance` browser value:

```json
{ "version": 1, "theme": "system", "sidebarCollapsed": false }
```

Supported choices are `light`, `dark`, and `system`. Invalid, corrupt, or future-version data falls back to system theme and expanded navigation. The blocking `public/theme-init.js` resolves the initial theme before application modules run; `ThemeProvider` keeps the document theme, color scheme, and theme-color metadata current. Its validation must stay consistent with the preference parser.

The Zustand store preserves both preferences on updates and synchronizes storage changes/clears across same-origin tabs. System mode follows media-query changes. Blocked storage keeps the controls usable in memory and reports that changes last for the session. These are device-local visual preferences, with no identity, organization, permission, or server state.

## Shell and routes

`AppShell` provides the skip link, main landmark, sidebar, topbar, breadcrumbs, search, quick create, and the phone shortcut bar. Signed out, the sidebar shows Overview and Appearance, plus Interface kit in development builds. Signed in, `useWorkspaceNavigation` builds the groups from the current member's permissions: Home, Tasks and Activity; then records; then insights and automation. Workspace administration lives in Settings, whose links come from `useSettingsLinks`. The sidebar, search and Settings share these lists, so a destination is declared once. Page transitions update the document title and focus the new heading. Route loading, failure with retry/reload, and unknown-location recovery have explicit states.

At widths below 900px, a bottom bar offers Home, Tasks, Search, Deals and More. More opens the full navigation as a modal sheet with focus trapping and Escape/close behavior. Desktop navigation supports a persistent compact mode with tooltips. Crossing into desktop closes the sheet.

Cmd+K or Ctrl+K toggles search. It finds pages, records the member can read, theme choices and create actions. Typing `new contact Dana Wells` opens the contact form with the name filled in. Arrow keys select, Enter opens, and Escape closes. Matching pages come first; records, create actions and themes follow once the record search finishes, so late results never change what Enter opens. Search traps focus and returns it to its trigger.

**New** lists the record types the member may create. `QuickCreate` opens the same form the record's own page uses, so validation and permissions are not duplicated. A record type added to `creatable-records.ts` appears in both New and search.

Home is a sales dashboard with four views: Overview, Team, My work and Workspace. It shows key numbers, trends, deals that need attention and the member's own priorities for a chosen period and filters. Each widget appears only with its read permission and has its own loading, empty and error state. Finishing a task offers Undo. See [Dashboard design](DASHBOARD_DESIGN.md).

Tasks is a board or a list, grouped by status, due date or assignee. See [Tasks design](TASKS_DESIGN.md).

Leads is an inbox with views, chips, a list or board and a preview beside it; a lead's page shows its status path, guidance and history. See [Leads design](LEADS_DESIGN.md).

`AuthLayout` is a reusable branded/content frame with responsive mobile composition. Sign-in/up, verification/resend, password recovery, and two-step workspace creation use it, with an additional labeled preview inside the Interface kit. Forms use shared fields, password visibility, autocomplete, Zod/React Hook Form validation, real pending/success/error states, and heading focus after confirmation. The account menu and protected security page show actual account/session state.

The workspace menu uses a Radix portal with nonmodal keyboard behavior, selected indicators, bounded membership choices, and links to all workspaces/creation. Highlighted secondary text inherits the readable foreground. The directory has actual search/paging and empty/error states; the summary shows only real organization data and initial completed checks. Onboarding retains its in-memory draft across review/back and context refreshes.

Collaboration pages use the same semantic tokens and shared controls. Members/invitations use labeled, keyboard-scrollable tables; teams use a searched/paged directory and details. Role cards explain fixed mappings. Destructive member/team/invitation actions require confirmation; Owner assignment adds a clear review warning and last-owner controls explain protection. Forms preserve drafts on request failure and focus invalid/conflicting fields. The team picker scrolls results independently of its visible footer and falls back to outer scrolling on short screens. Scope/grant changes close obsolete dialogs and focus the current heading. All action visibility derives from server capabilities; the API remains authoritative.

## Verification and future acceptance

Behavioral and browser tests cover persistence, pre-paint theming with app modules blocked, system preference changes, cross-tab/clear events, corrupt/blocked storage, keyboard actions, focus traps/restoration, route failure recovery, real health loading/retry, Mailpit-backed account/invitation flows, session revocation, password confirmation, same-page links, workspace switching, collaboration and permission loss. [Progress](PROGRESS.md) records current counts and execution results for both web modes.

Axe checks cover tested WCAG A/AA rules across foundation/account/workspace/collaboration surfaces in both themes and tested overlays. Screenshots include Members, Teams, details, Roles and invitation/role/member/team dialogs alongside the existing shell/account surfaces. Foundation reflow is checked at 320px, 640px (200% equivalent viewport), and 768px; account/workspace/collaboration surfaces include 320px checks with contained table scrolling. Native browser zoom and manual VoiceOver/NVDA checks have not been performed; automated scans do not establish complete accessibility conformance.

For future features, continue semantic landmarks, visible focus, descriptive labels, adequate contrast, reduced motion, responsive composition, and complete feedback states. Use dialogs for short tasks, dedicated pages for complex workflows, and panels for contextual editing. Expose navigation when the destination actually works.

## Settings and history interfaces

Grouped Personal/Workspace navigation reuses shell tokens and exposes implemented, permission-aware destinations. Profile/preferences/General use shared labeled fields, React Hook Form/Zod, original revisions, focused field errors and deliberate conflict recovery. Appearance has an explicit account-default action alongside immediate device controls. Notification dialogs use the shared portal/focus primitives and real empty/error/read/open states.

Audit tables have named keyboard-focusable scroll regions, UTC date filter labels and regional timestamps. Home shows setup progress until every step is done or skipped, and **All steps** opens the list with skip and restore. Automated axe checks, keyboard/focus/Escape, both themes, desktop/mobile screenshots and 320px contained reflow cover these surfaces. Manual native screen-reader and zoom validation remain release work. See [Settings and audit](SETTINGS_AUDIT.md).
