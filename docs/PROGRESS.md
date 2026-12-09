# Progress

Updated: 2026-11-26 (Asia/Kolkata).

## Current state

- Phase: **1 — SaaS foundation, in progress**.
- Completed milestones: **1.1 — Repository and infrastructure** and **1.2 — Design system and application shell**, locally verified.
- Next milestone: **1.3 — Authentication**, awaiting the user's instruction.
- Working project name: `crm-platform`; final brand/domain/remote repository undecided.
- Local branch: `feat/design-system-shell`.
- Source: [shared SaaS CRM planning conversation](https://chatgpt.com/share/6b082f46-d708-83e8-a94a-206a6405e680), preserved as [MASTER_SPEC.md](MASTER_SPEC.md).

## Completed functionality

- Independent pnpm 12 / Turborepo workspace, exact dependency versions, and a frozen-installable lockfile.
- React 19 / Vite 8 / Tailwind 4 app with TanStack Router/Query and shared Zod health contracts.
- NestJS 12 API: strict environment validation, safe Pino logging, fresh request IDs, Helmet, explicit CORS, Problem Details errors, local Swagger.
- Real process liveness and bounded PostgreSQL/Redis readiness. Dependency failures return 503 without connection strings or exception messages.
- Prisma 7 ESM client, PostgreSQL driver adapter, identity/organization/team/permission/settings/audit schema, checked-in initial SQL migration, and ER diagram.
- Organization-aware foreign keys for membership roles, team membership, invitation roles/inviters, and permission grants.
- Separate local PostgreSQL 17, Redis 7, and Mailpit containers with persistent volumes and loopback-only published ports.
- Dedicated `crm_test` database and a runner that refuses unsafe database URLs before migration or cleanup.
- Shared `@crm/ui` package with semantic light/dark tokens, Radix-based primitives, self-hosted Geist, accessible dialogs/sheets/tooltips, selection controls, loading/empty/error/success feedback, and toasts.
- Validated device-local light/dark/system and compact-sidebar preferences, pre-paint theme bootstrap, system preference tracking, cross-tab updates, and graceful corrupt/blocked-storage behavior.
- Reusable responsive shell with persisted desktop navigation, modal mobile navigation, breadcrumbs, theme actions, skip link, route heading focus, and a searchable Cmd/Ctrl+K command palette.
- Working Appearance and Interface kit pages, interactive token search and feedback examples, reusable authentication layout preview, and route loading/error/not-found recovery. No authentication form or route is implied by the layout.
- Development Overview retains live service status, real loading/retry, and the API reference. The completed customer workspace remains a later milestone.
- GitHub Actions configuration, browser tests, accessibility scans, and full product/engineering documentation.

## Verification actually executed

| Check                                           | Result                                                                                     |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `pnpm install --frozen-lockfile --offline`      | Passed                                                                                     |
| `docker compose config --quiet`                 | Passed                                                                                     |
| `docker compose up -d --wait`                   | Services running; PostgreSQL and Redis healthy                                             |
| `pnpm db:generate` / `pnpm db:validate`         | Passed                                                                                     |
| Initial migration on application/test databases | Applied successfully to empty databases                                                    |
| `pnpm lint`                                     | Passed, zero lint warnings                                                                 |
| `pnpm typecheck`                                | Passed                                                                                     |
| `pnpm test`                                     | 18 passed: 7 API/runner-safety, 11 web                                                     |
| `pnpm test:integration`                         | 7 passed against real PostgreSQL                                                           |
| `pnpm build`                                    | Web, API, shared contracts, and UI built; no large-chunk warnings                          |
| `pnpm test:e2e`                                 | 48 passed across desktop/mobile Chromium using Vite development                            |
| `pnpm test:e2e:preview`                         | Same 48 cases passed using the production web assets                                       |
| Automated axe scans                             | No violations in tested WCAG A/AA rules across three pages/both themes and tested overlays |
| Screenshot inspection                           | Desktop/mobile pages, auth preview, command dialog, and 320px drawer reviewed              |
| `pnpm dev` smoke check                          | All workspace tasks started; proxied readiness returned 200 with both dependencies up      |
| `pnpm format:check`                             | Passed after final handoff edits                                                           |

This is 25 passing unit/HTTP/database tests and 48 browser cases repeated against two web serving modes. Browser coverage includes pre-paint theme resolution, system changes, reload/cross-tab preferences, corrupt/blocked storage, keyboard navigation, modal focus, real loading, failed route recovery, and reflow at 320/640/768px. Automated scans are not a full manual accessibility certification; manual screen-reader checks and native browser zoom have not been performed. Temporary app servers were stopped after validation; local infrastructure remains running.

## Review findings resolved

- The execution shell selected Homebrew Node 23 despite installed Node 24. Checks used Node 24.22.0 explicitly; `.nvmrc` and engine validation prevent unsupported installations. Global Node defaults were not changed.
- pnpm 12 ignores legacy build approval settings. The workspace uses explicit package capabilities and does not link dependency-provided agent skills.
- An existing unrelated service occupied PostgreSQL port 55432. This project uses **55433**; Redis **56379**, Mailpit **58025/51025**.
- A browser regression exposed mounted-router truncation in Problem Details paths. Errors now preserve the original API path while stripping query parameters; safe request IDs are verified.
- Direct database tests validate the URL before constructing their client or registering cleanup hooks.
- The command library labels its input from the root label; setting that label fixed its accessible name without overriding keyboard behavior.
- Axe exposed insufficient muted-text contrast on the authentication preview's violet panel. The panel now uses the stronger secondary foreground token.
- Radix radio navigation defers focus. Browser tests hold the arrow key until selection settles, matching physical keyboard timing rather than relying on an immediate press/release.
- Lazy routes/commands and explicit React/Radix/TanStack chunks keep the initial bundle bounded. Rolldown preserves module execution order; the full browser suite validates the actual production assets.

## Pending functionality and limitations

- **Milestones 1.3–1.7 remain pending:** authentication, secure sessions, onboarding, tenant context, RBAC/member/invitation/team APIs and UI, the real customer workspace home, settings/audit functionality, and release validation.
- Compound database constraints are verified. Scoped repositories, authenticated membership, cross-tenant read protection, and last-owner rules must be implemented before customer-data endpoints.
- No demo login, mail-sending operation, CRM records, billing, or AI functionality exists yet. Mailpit is infrastructure for milestone 1.3. Phase 2 and later have not begun.
- GitHub Actions is configured but has not run on GitHub. No remote repository or deployment exists; validation is on macOS/Node 24 with Docker.
- Jest emits the Node experimental VM-modules notice; Playwright inherits a harmless color-environment notice. Installation reports a transitive `glob` deprecation. These are tooling notices, not failed checks. Full dependency/security review remains in milestone 1.7.

## Technical decisions

See [ADR 0001](adr/0001-foundation.md) and [ADR 0002](adr/0002-application-shell.md). Preserve React/Vite + NestJS + Prisma, the modular monolith, and shared-schema tenancy. Shared UI source/tokens live in `packages/ui`; server state stays in TanStack Query and browser visual/transient shell state in Zustand. Install later domain libraries when they have real consumers.

## Continuation instructions

1. Read `AGENTS.md`, `MASTER_SPEC.md`, the architecture/design/security docs, and this file.
2. Run `nvm use` if needed, then `pnpm infra:up`, `pnpm db:generate`, `pnpm db:migrate`, and `pnpm dev`.
3. On the user's instruction, begin milestone **1.3** with a plan for registration/verification, login/logout, password recovery, opaque server sessions and revocation, Argon2id, CSRF/rate limits, protected routes, and local Mailpit-backed verification. Reuse the completed authentication layout and UI primitives.
4. Preserve the real diagnostics, appearance controls, and accessible shell. Add account/organization controls when their flows work. The current health page does not replace the required workspace home; browser preferences never establish authorization.
5. Update this record with actual results after each milestone. Phase 2 requires explicit user approval.
