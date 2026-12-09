# CRM Platform

A new multi-tenant SaaS CRM for small businesses and B2B teams. `crm-platform` is a working name; brand and domain are undecided.

**Current scope:** Phase 1 foundation, with milestones 1.1 and 1.2 implemented and locally verified. Authentication, team management, CRM records, and AI features remain pending. See [progress](docs/PROGRESS.md).

## Quick start

Prerequisites: Node 24.15+, pnpm 12, and a running Docker engine.

```bash
cp .env.example .env
pnpm install && pnpm infra:up
pnpm db:generate && pnpm db:migrate && pnpm dev
```

Open <http://localhost:5174>. API liveness: <http://127.0.0.1:4100/api/v1/health/live>. Local API reference: <http://127.0.0.1:4100/api/docs>. Mailpit: <http://localhost:58025>.

Available pages: [Overview](http://localhost:5174/), [Appearance](http://localhost:5174/settings/appearance), and [Interface kit](http://localhost:5174/design-system). Use **Cmd+K / Ctrl+K** to find a page or appearance action. Theme and sidebar choices persist on this device.

## Foundation

- React, TypeScript, Vite, Tailwind 4, and TanStack Router/Query.
- Shared Radix-based UI primitives, self-hosted Geist, persistent light/dark/system themes, responsive navigation, and an accessible command palette.
- Interactive component guide, recovery/loading states, and a reusable authentication layout preview.
- NestJS REST API and shared Zod response contracts.
- PostgreSQL/Prisma schema with tenant-aware relationship constraints.
- Isolated local PostgreSQL, Redis, and Mailpit services.
- Automated checks and a roadmap for the remaining Phase 1 milestones.

## Architecture

The modular monolith keeps web and API independently deployable. `apps/web` owns browser UI; `apps/api` owns server operations and database migrations. `packages/ui` owns shared components and tokens, `packages/contracts` shares response validation, and `packages/typescript-config` shares compiler settings. [Architecture](docs/ARCHITECTURE.md) explains the boundaries.

## Development

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
pnpm build
pnpm test:e2e
pnpm test:e2e:preview
pnpm format:check
```

Integration tests require the isolated `crm_test` database created by the local PostgreSQL container. Browser tests require Playwright Chromium: `pnpm exec playwright install chromium`. [Development guide](docs/DEVELOPMENT.md) documents environment variables and troubleshooting.

## Product and engineering context

- [Full supplied specification](docs/MASTER_SPEC.md)
- [Product](docs/PRODUCT.md) · [Roadmap](docs/ROADMAP.md) · [Progress](docs/PROGRESS.md)
- [Design system](docs/DESIGN_SYSTEM.md) · [Database](docs/DATABASE.md) · [Security](docs/SECURITY.md)
- [Foundation decision](docs/adr/0001-foundation.md) · [Shell decision](docs/adr/0002-application-shell.md) · [Current plan](.planning/plans/01-02-PLAN.md)

## Deployment

No infrastructure has been deployed. Local credentials and Compose are for development only. Production hosting, mail delivery, secrets, TLS, backup/restore, session security, and release approval must be resolved before launch.

## Contributing

Read `AGENTS.md`, follow the phase boundaries, keep changes reviewable, and include relevant verification results. Never reset a database or publish the project without authorization.

## License

Private project. No open-source license has been selected.
