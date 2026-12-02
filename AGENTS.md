# CRM Platform

Read `docs/MASTER_SPEC.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md` before changes.

- Phase 1 is locally accepted and Phase 2 is complete locally. Phase 3 is authorized. Work through Phase 3 milestone by milestone. Later phases require explicit approval.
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
- Follow `AuthorizationModule`/`CollaborationModule` for permissions: deny missing metadata, repeat grants in reads, and recheck active session/current actor inside mutations. Lock the acting account then the organization; preserve central assignment and last-owner rules. Teams never grant permissions. Read `docs/AUTHORIZATION.md` before extending this boundary.
- Invitation jobs must retain organization/invitation/generation scope and recheck current inviter authority before SMTP and acceptance. Never persist invitation secrets in browser storage or expose them through a preview API. Run integration and browser suites sequentially against the shared local test database.
- Settings forms must retain their original revision with the draft; never send a refreshed revision with old values. Preserve same-scope General drafts above tenant refreshes, discard on actual scope/grant changes, and keep drafts after failed reloads. Account appearance defaults are explicit; device controls stay immediate.
- Audit writes use the closed writer inside the business transaction. Enforce exactly one account/workspace scope, preserve safe snapshots, and never log arbitrary request bodies or credentials. Readers repeat current grants and sanitize legacy metadata. Notification scope includes the actual recipient user and membership. See `docs/SETTINGS_AUDIT.md`.
- Run root verification scripts sequentially: Prisma generation writes shared output and shared package builds clean their output directories. Never regenerate/rebuild shared dependencies during a browser suite.
- Do not deploy, provision paid resources, reset a database, or begin later phases without authorization.

Brand and domain are undecided. `crm-platform` is a working name. The authorized GitHub repository is `git@github.com:Nitish27/crm-platform.git`; publish only when requested.
