# CRM Platform

Read `docs/MASTER_SPEC.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md` before changes.

- Build Phase 1 only. Phase 2 requires the user's explicit approval.
- Preserve React + Vite, NestJS, Prisma, PostgreSQL, and server-managed sessions.
- Work inside this project; sibling projects are unrelated.
- Use `organizationId` as the tenant key. Authenticate membership before accessing tenant data, scope database operations, and preserve compound foreign keys.
- Never expose passwords, token hashes, session tokens, or connection strings in responses or logs.
- Use explicit backend permissions; browser permissions only control presentation.
- Implement real, integrated behavior. Expose navigation only for functional destinations; never invent CRM metrics or fake API success.
- Add meaningful behavioral tests for service behavior and security boundaries. Run the relevant checks before claiming completion.
- Keep features cohesive and small. Add packages only when they have an immediate consumer.
- Keep `docs/PROGRESS.md` accurate, including commands actually executed and unverified work.
- Reuse the existing exact-Origin/session-bound CSRF boundary for every future cookie-authenticated mutation, including routes outside `/auth`.
- `SessionGuard` establishes a verified account, not organization membership or permissions. Passive session checks must not keep idle sessions alive. Never persist account/credential state in browser storage.
- Follow `OrganizationsModule`/`TenantGuard` for tenant access: repeat user/organization/membership predicates in data queries. Active session selection never grants access. Keep tenant queries keyed by account and organization; cancel/remove old scope on switching and authentication changes.
- Do not deploy, provision paid resources, reset a database, or begin later phases without authorization.

Brand, domain, and remote repository are undecided. `crm-platform` is a working name.
