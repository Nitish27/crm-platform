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
  Future[Future email module] -.-> Mailpit[Local Mailpit]
```

This is a modular monolith, with independent web and API builds. There are no worker, Python, AI, billing, or CRM domain implementations yet. Add domain modules only as their milestones begin.

## Foundation boundaries

The API owns environment validation, request IDs, structured logs, safe errors, and dependency health. Liveness is independent of PostgreSQL/Redis. Readiness performs bounded checks and reports only dependency states. Shared contracts validate health responses at the browser boundary.

The web consumes relative `/api` URLs. Vite proxies local requests to the API. Production should route the SPA and API through a shared origin or explicitly configure credentialed origins, cookies, and CSRF controls during the authentication milestone.

## Browser application

`app/layouts/app-shell.tsx` owns the sidebar, topbar, main landmark, and command dialog. `app/components` holds focused shell pieces and page loading/error states. Feature pages provide content only; the live foundation diagnostics retain their existing Query/API boundary.

Working routes are `/`, `/settings/appearance`, and `/design-system`. Appearance and the interface kit load through TanStack lazy route components; the command palette loads when opened. Stable React, Radix, and TanStack dependencies have separate production chunks with module execution order preserved. Production preview has the same local `/api` proxy as development, and the entire browser suite runs against both builds.

`packages/ui` follows the existing dual-format tsup package pattern and exposes locally owned shadcn-style source components with Radix primitives, cmdk, and Sonner. Global tokens live in `packages/ui/src/styles.css`; feature/layout styles remain scoped by semantic classes. Geist files are served locally, with the supplied font license included in public assets.

Zustand owns two distinct concerns: versioned device-local visual preferences in `features/appearance`, and transient command/mobile-navigation state in `app/stores`. The blocking `public/theme-init.js` script resolves appearance before application modules execute. `ThemeProvider` tracks device changes and cross-tab storage events. Visual preferences never establish identity, tenant context, or authorization.

The authentication layout is a reusable component shown inside the interface kit. It provides no sign-in route or form. Organization switching, identity menus, notifications, and permission-aware tenant navigation require their later backend milestones.

## Required application flow in later milestones

Authenticated session → verified user → selected organization → active membership → required permission → tenant-scoped service/repository → database. Organization IDs supplied by clients never establish authorization. Composite foreign keys prevent tenant-mismatched relationships; they do not replace application authorization.

## Versions and reproducibility

Use Node 24 LTS and pnpm 12. Package versions are exact and the lockfile is checked in. TypeScript 5.9 is intentionally selected because the current ESLint/ts-jest/Swagger compatibility ranges do not all support TypeScript 7. Prisma 7.10.1 avoids the registry's prerelease Prisma 8 tag. The Prisma PostgreSQL driver adapter is mandatory for this Prisma version.

See [ADR 0001](adr/0001-foundation.md). The schema does not automatically make all raw Prisma operations tenant-safe; a membership-aware data access boundary and adversarial access tests are required before tenant APIs ship.
