# Phase 1 release validation

Validation ran on 2026-12-01 with Node 24.22.0, pnpm 12.23.0, PostgreSQL 17, Redis, Mailpit, and Playwright Chromium. The scope is the SaaS foundation through Settings and Audit. See the [Phase 1 acceptance criteria](MASTER_SPEC.md#21-phase-1-definition-of-done).

## Baseline and final candidate

| Check                | Result                                                                                                                                                                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fresh setup          | A clean source directory passed frozen installation and environment setup with the patched lockfile. Repeating environment setup preserved the generated secret.                                                                                           |
| Database             | All 12 migrations applied to a newly created empty local PostgreSQL database. Repeating migration deployment applied zero changes. The existing application database was already current.                                                                  |
| Full browser suites  | Commit `15cc8f5` passed all 112 cases in Vite development and all 112 against the production preview build. Each run covered desktop and mobile Chromium with real API, database, and mail services.                                                       |
| Final local checks   | Lint, formatting, type checks, Prisma validation, 41 unit and HTTP cases, 84 real database integration cases, and production builds passed.                                                                                                                |
| Final preview retest | All 26 targeted desktop and mobile cases passed with the patched dependencies. These covered registration, settings, audit, notifications, accessibility, and teams.                                                                                       |
| Development startup  | `pnpm dev` served the sign-in page and same-origin proxy. Readiness and the anonymous session returned 200. OpenAPI documented all 13 Settings and Audit operations. Six anonymous reads returned 401 and seven mutations without CSRF proof returned 403. |
| Build comparison     | The patched clean build produced byte-identical API and web output files relative to the baseline build.                                                                                                                                                   |
| Hosted CI            | GitHub Actions passed at `40153af`. That run predates the dependency patch. [Hosted baseline result](https://github.com/Nitish27/crm-platform/actions/runs/46623852302)                                                                                    |

## Behaviors exercised

| Area                     | Verified behavior                                                                                                                                                                                                                       |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts                 | Registration, Mailpit email verification, sign-in and sign-out, password recovery, session listing and revocation, and passive reads that preserve idle expiry.                                                                         |
| Workspaces               | Creation and onboarding, idempotent retries, multiple organizations and switching, cross-tab cleanup, and protection against stale context.                                                                                             |
| Authorization            | Invitation and acceptance, role assignment and restrictions, negative cross-tenant requests, revoked grants, and concurrent last-owner protection.                                                                                      |
| Teams and alerts         | Team creation, editing and deletion, scoped member assignment, read-only controls, notification preferences, and recipient-only read and acknowledgement.                                                                               |
| Settings and audit       | Personal and workspace updates, drafts and revision conflicts, explicit appearance defaults, atomic audit rollback, history ownership, and bounded filtering and paging.                                                                |
| Accessibility and layout | axe rules, keyboard navigation, dialog focus and restoration, both themes, 320 px reflow, tablet widths, and contained table scrolling. Visual review included mobile team details, narrow audit history, and desktop General settings. |

## Dependency updates

The first registry audit identified a glob advisory in Jest tooling and a cross-spawn advisory affecting Windows command execution. The lockfile now pins `glob` 14.0.6 and `cross-spawn` 7.1.0 through overrides. No direct package was added. [glob advisory](https://github.com/advisories/GHSA-qxr8-q827-836c) · [cross-spawn advisory](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)

## Production checks still to schedule

- Validate the deployed HTTPS origin, proxy headers, secure cookies, and authenticated SMTP with the chosen infrastructure.
- Exercise backup restoration and define audit and notification retention, queue monitoring, and operational cleanup.
- Measure scoped history search under representative production volume and decide whether to add PostgreSQL row-level security as defense in depth.
- Test native screen readers and actual browser zoom. The automated browser coverage uses Chromium and viewport-based reflow.

Phase 2 is a separate scope. See [Roadmap](ROADMAP.md).
