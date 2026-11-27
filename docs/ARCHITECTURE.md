# Architecture

## Structure

```text
apps/web                    React/Vite browser application
apps/api                    NestJS server, Prisma schema and migrations
packages/contracts          Zod contracts consumed by both apps
packages/ui                 Shared components and semantic design tokens
packages/typescript-config  Strict shared compiler configuration
infrastructure/docker      Local database initialization
docs                        Requirements, design, decisions, and progress
```

```mermaid
flowchart LR
  Web[React / Vite] -->|same-origin /api proxy in development| API[NestJS REST API]
  API --> Prisma[Prisma / pg adapter]
  Prisma --> DB[(PostgreSQL)]
  API --> Redis[(Redis)]
  API --> Outbox[Encrypted transactional mail outbox]
  Outbox --> Mailpit[Local Mailpit / configured SMTP]
```

This is a modular monolith, with independent web and API builds. Email delivery runs as a small leased outbox consumer inside the API process. There is no separate worker service, Python, AI, billing, or CRM domain implementation. Add domain modules as their milestones begin.

## Foundation boundaries

The API owns environment validation, request IDs, structured logs, safe errors, and dependency health. Liveness is independent of PostgreSQL/Redis. Readiness performs bounded checks and reports only dependency states. Shared contracts validate health responses at the browser boundary.

The web consumes relative `/api` URLs with same-origin cookies. Vite proxies local requests to the API. Authentication validates the exact configured web Origin and session-bound CSRF proof. Production must route the SPA/API through a shared HTTPS origin and validate proxy/cookie behavior; no broad proxy trust is enabled.

## Browser application

`app/layouts/app-shell.tsx` owns the sidebar, topbar, main landmark, and command dialog. `app/components` holds focused shell pieces and page loading/error states. Feature pages provide content only; the live foundation diagnostics retain their existing Query/API boundary.

Working routes are `/`, `/settings/appearance`, and `/design-system`. Appearance and the interface kit load through TanStack lazy route components; the command palette loads when opened. Stable React, Radix, and TanStack dependencies have separate production chunks with module execution order preserved. Production preview has the same local `/api` proxy as development, and the entire browser suite runs against both builds.

`packages/ui` follows the existing dual-format tsup package pattern and exposes locally owned shadcn-style source components with Radix primitives, cmdk, and Sonner. Global tokens live in `packages/ui/src/styles.css`; feature/layout styles remain scoped by semantic classes. Geist files are served locally, with the supplied font license included in public assets.

Zustand owns two distinct concerns: versioned device-local visual preferences in `features/appearance`, and transient command/mobile-navigation state in `app/stores`. The blocking `public/theme-init.js` script resolves appearance before application modules execute. `ThemeProvider` tracks device changes and cross-tab storage events. Visual preferences never establish identity, tenant context, or authorization.

`RootLayout` selects the existing shell or the shared `AuthLayout`. Lazy account routes are `/sign-in`, `/sign-up`, `/verify-email`, `/forgot-password`, and `/reset-password`. The protected `/settings/security` page and actual account menu list/revoke sessions and sign out. Organization switching, notifications, and permission-aware tenant navigation remain in later milestones.

`features/auth/api.ts` validates shared contracts and keeps account/CSRF state in TanStack Query. The router uses the same query client and performs a fresh server check for protected navigation. Session-query observer remounts do not cancel the promise the router awaits. BroadcastChannel contains only change notifications; no identity/credential is persisted. Fragment link capture handles same-page navigation and clears the URL without storing the token.

## Account services

`AuthModule` separates strict HTTP contracts, password/crypto/CSRF/cookie boundaries, authentication, account tokens, session persistence, guards, and Redis limits. `MailModule` provides a PostgreSQL transactional outbox and bounded SMTP retries. Token/session creation, reset, verification, and revocation use Prisma transactions; account row locks serialize credential changes. Credential hashes never enter presenters. Session authentication establishes a verified user only; tenant membership/permissions are a separate future boundary.

See [Authentication](AUTHENTICATION.md) for the endpoint inventory, expiry/activity rules, mail encryption/leases, and operational limits. Browser tests force the compiled API to use the validated test database and clean up only their run's generated accounts. Development and production-preview web modes use the same real API/SMTP behavior.

## Required application flow in later milestones

Authenticated session → verified user → selected organization → active membership → required permission → tenant-scoped service/repository → database. Organization IDs supplied by clients never establish authorization. Composite foreign keys prevent tenant-mismatched relationships; they do not replace application authorization.

## Versions and reproducibility

Use Node 24 LTS and pnpm 12. Package versions are exact and the lockfile is checked in. TypeScript 5.9 is intentionally selected because the current ESLint/ts-jest/Swagger compatibility ranges do not all support TypeScript 7. Prisma 7.10.1 avoids the registry's prerelease Prisma 8 tag. The Prisma PostgreSQL driver adapter is mandatory for this Prisma version.

See [ADR 0001](adr/0001-foundation.md). The schema does not automatically make all raw Prisma operations tenant-safe; a membership-aware data access boundary and adversarial access tests are required before tenant APIs ship.
