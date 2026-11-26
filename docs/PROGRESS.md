# Progress

Updated: 2026-11-26 (Asia/Kolkata).

## Current state

- Phase: **1 — SaaS foundation, in progress**.
- Completed milestone: **1.1 — Repository and infrastructure**, locally verified.
- Next milestone: **1.2 — Design system and application shell**.
- Working project name: `crm-platform`; final brand/domain/remote repository undecided.
- Local branch: `feat/phase1-foundation`.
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
- Responsive development overview with live service status, retry, automatic light/dark appearance, and a real API reference. This is not the completed customer workspace.
- GitHub Actions configuration, browser tests, accessibility scans, and full product/engineering documentation.

## Verification actually executed

| Check                                           | Result                                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile --offline`      | Passed                                                                                |
| `docker compose config --quiet`                 | Passed                                                                                |
| `docker compose up -d --wait`                   | Services running; PostgreSQL and Redis healthy                                        |
| `pnpm db:generate` / `pnpm db:validate`         | Passed                                                                                |
| Initial migration on application/test databases | Applied successfully to empty databases                                               |
| `pnpm lint`                                     | Passed, zero lint warnings                                                            |
| `pnpm typecheck`                                | Passed                                                                                |
| `pnpm test`                                     | 11 passed: 7 API/runner-safety, 4 web                                                 |
| `pnpm test:integration`                         | 7 passed against real PostgreSQL                                                      |
| `pnpm build`                                    | Web, API, shared contracts built                                                      |
| `pnpm test:e2e`                                 | 12 passed across desktop/mobile Chromium                                              |
| Automated axe scans                             | No violations in tested WCAG A/AA rules, both themes and viewport sizes               |
| Screenshot inspection                           | Desktop/mobile light/dark reviewed; no clipping or page overflow observed             |
| `pnpm dev` smoke check                          | All workspace tasks started; proxied readiness returned 200 with both dependencies up |
| `pnpm format:check`                             | Passed before handoff edits; checked again after this update                          |

Total: **30 passing automated tests**, plus accessibility scans and build/tooling checks. Automated scans are not a full manual accessibility certification. Temporary app servers were stopped after validation; local infrastructure remains running.

## Review findings resolved

- The execution shell selected Homebrew Node 23 despite installed Node 24. Checks used Node 24.22.0 explicitly; `.nvmrc` and engine validation prevent unsupported installations. Global Node defaults were not changed.
- pnpm 12 ignores legacy build approval settings. The workspace uses explicit package capabilities and does not link dependency-provided agent skills.
- An existing unrelated service occupied PostgreSQL port 55432. This project uses **55433**; Redis **56379**, Mailpit **58025/51025**.
- A browser regression exposed mounted-router truncation in Problem Details paths. Errors now preserve the original API path while stripping query parameters; safe request IDs are verified.
- Direct database tests validate the URL before constructing their client or registering cleanup hooks.

## Pending functionality and limitations

- **Milestones 1.2–1.7 remain pending:** full product shell, persistent theme preferences, command palette, authentication, secure sessions, onboarding, tenant context, RBAC/member/invitation/team APIs and UI, settings/audit functionality, and release validation.
- Compound database constraints are verified. Scoped repositories, authenticated membership, cross-tenant read protection, and last-owner rules must be implemented before customer-data endpoints.
- No demo login, mail-sending operation, CRM records, billing, or AI functionality exists yet. Mailpit is infrastructure for milestone 1.3. Phase 2 and later have not begun.
- GitHub Actions is configured but has not run on GitHub. No remote repository or deployment exists; validation is on macOS/Node 24 with Docker.
- Jest emits the Node experimental VM-modules notice; Playwright inherits a harmless color-environment notice. Installation reports a transitive `glob` deprecation. These are tooling notices, not failed checks. Full dependency/security review remains in milestone 1.7.

## Technical decisions

See [ADR 0001](adr/0001-foundation.md). Follow the supplied React/Vite + NestJS + Prisma stack. Use a modular monolith and shared-schema tenancy. Install later UI/domain libraries only when they have real consumers.

## Continuation instructions

1. Read `AGENTS.md`, `MASTER_SPEC.md`, the architecture/design/security docs, and this file.
2. Run `nvm use` if needed, then `pnpm infra:up`, `pnpm db:generate`, `pnpm db:migrate`, and `pnpm dev`.
3. Begin milestone **1.2** with a small plan: real shared UI primitives, typography, persistent light/dark/system preference, responsive/collapsible shell, auth layout, and an accessible command palette. Keep navigation limited to functional destinations.
4. Proceed to authentication in 1.3 with opaque sessions, Argon2id, and CSRF protection. The current health page does not replace the required workspace home.
5. Update this record with actual results after each milestone. Phase 2 requires explicit user approval.
