# ADR 0001: Foundation stack and phase boundaries

Date: 2026-11-26. Status: accepted from the user-supplied specification.

## Context

The shared conversation supplies a detailed commercial SaaS CRM specification. Existing sibling projects are unrelated. Brand and domain discussions did not conclude with an available choice.

## Decision

Create `crm-platform` as an independent local pnpm/Turborepo monorepo. Use React/Vite, NestJS REST, PostgreSQL/Prisma, Redis, and Mailpit for development. Retain strict TypeScript, Zod boundary contracts, TanStack Router/Query, and Tailwind 4. Use Node 24 LTS and exact compatible package versions.

Use Prisma 7 with the pg driver adapter and a generated ESM client compatible with the NestJS build. Share contracts as CJS/ESM outputs for the independent consumers. Keep configuration and contracts as the only initial shared packages; add `ui` when primitives are reused.

Start with shared-schema tenancy and tenant-aware foreign keys. Enforce authenticated membership and permissions in later milestones before business endpoints exist. Require a distinct integration-test database.

Follow the Phase 1 milestone sequence. Later phases, hosted deployment, paid services, brand selection, and remote repository creation are not part of this foundation milestone.

## Alternatives and consequences

Next.js/Drizzle/Cloudflare-based templates would change the supplied architecture; retain Vite/Prisma/NestJS. Microservices introduce operational cost without a current requirement; use the modular monolith. RLS adds useful defense but needs a deliberate transaction/pool strategy; defer it while retaining composite constraints and requiring application-scoped access.

This foundation does not claim secure session handling or launch readiness until the corresponding milestones and adversarial tests pass.
