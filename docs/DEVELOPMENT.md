# Development

## Setup

Use Node 24.15 or newer within Node 24, pnpm 12, and Docker Compose. Run commands from the project root. `pnpm` is pinned in `packageManager`; use your normal Node version manager and Corepack if necessary.

```bash
cp .env.example .env
pnpm install
pnpm infra:up
pnpm db:generate
pnpm db:migrate
pnpm dev
```

The development web server runs at <http://localhost:5174>; API at <http://127.0.0.1:4100>. The browser uses Vite's `/api` proxy. Both development app servers bind to loopback. Restart app servers after changing environment variables.

`pnpm infra:stop` stops only this Compose project's services and retains data. No reset is part of normal setup.

## Environment

| Variable                                 | Purpose                                               | Local default                      |
| ---------------------------------------- | ----------------------------------------------------- | ---------------------------------- |
| `NODE_ENV`                               | Server mode; controls production documentation policy | `development`                      |
| `API_HOST` / `API_PORT`                  | API bind address and port                             | `127.0.0.1` / `4100`               |
| `WEB_ORIGIN`                             | Exact allowed browser origin                          | `http://localhost:5174`            |
| `LOG_LEVEL`                              | Pino log level                                        | `info`                             |
| `DATABASE_URL`                           | Application PostgreSQL connection                     | Local `crm` database on `55433`    |
| `TEST_DATABASE_URL`                      | Isolated integration database; must end in `_test`    | Local `crm_test` database          |
| `REDIS_URL`                              | Redis readiness connection                            | `redis://127.0.0.1:56379`          |
| `POSTGRES_USER/PASSWORD/DB`              | Compose database bootstrap credentials                | Development-only values in example |
| `POSTGRES_PORT` / `REDIS_PORT`           | Host service ports                                    | `55433` / `56379`                  |
| `MAILPIT_SMTP_PORT` / `MAILPIT_WEB_PORT` | Local email capture                                   | `51025` / `58025`                  |

The root scripts load the project's `.env`. Do not use a sibling or parent environment file. Prisma generation/validation can run without a database; migration and integration checks require PostgreSQL.

## API diagnostics

- `GET /api/v1/health/live`: 200 when the process can serve requests. Returns `status: ok` and an ISO timestamp.
- `GET /api/v1/health/ready`: 200 when PostgreSQL and Redis respond; otherwise 503. Returns `status: ok|degraded`, an ISO timestamp, and `dependencies.database` / `dependencies.redis` as `up|down`.
- `GET /api/docs`: local Swagger reference; unavailable in production.

No authentication is required for these narrow health checks. They never return database errors, URLs, credentials, user data, or session information. Errors use `application/problem+json` with `type`, `title`, `status`, `detail`, `instance`, and `requestId`.

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
pnpm test:e2e:preview
pnpm format:check
```

`test:integration` validates the dedicated test URL, deploys migrations there, tests real foreign-key rejection, and cleans up only its own records. It never resets the application database. Playwright starts its own app servers on the normal development ports; stop a separate `pnpm dev` first. `test:e2e` uses Vite development; `test:e2e:preview` runs the same suite against the previously built web assets. Build before either browser run because both start the compiled API. CI is configured for both runs with disposable PostgreSQL and Redis services.

## UI development

The available routes are `/`, `/settings/appearance`, and `/design-system`. Use Cmd+K or Ctrl+K for navigation/theme commands. Desktop navigation supports a compact mode; mobile uses a modal sheet. Preferences save immediately under `crm:appearance` and sync across same-origin tabs. Blocked storage falls back to session-only changes.

`pnpm dev` watches both shared packages as well as the apps. When running an app by itself, build its shared dependencies first (`pnpm --filter @crm/contracts build` and `pnpm --filter @crm/ui build`). Edit shared components in `packages/ui/src/components` and tokens in `packages/ui/src/styles.css`; the web stylesheet imports the shared CSS directly. The component guide exercises real controls and the auth layout without a fake sign-in flow.

Browser artifacts are ignored under `test-results/` and `playwright-report/`. The visual suite saves page/theme screenshots, a 320px drawer view, authentication-layout captures, and a command accessibility-tree snapshot. The latest browser run replaces the previous report.

## Troubleshooting

Readiness failure: start Compose, check `docker compose ps`, confirm the URLs match the host ports, and run migrations. An API liveness response can still succeed when a dependency is down; this is deliberate.

Port conflict: use `docker compose ps` and your local port tools to identify the owner; do not stop unrelated containers. Changing `API_PORT` also requires changing the Vite proxy and Playwright base setup.

Existing development volume missing `crm_test`: bootstrap scripts run only on an empty volume. Create a separate local test database explicitly using your PostgreSQL tooling; do not remove the volume to fix it.

Mailpit is reserved for milestone 1.3. There is currently no email-sending API or demo login.

If pnpm reports an unsupported Node engine despite a newer shell runtime, check `command -v node` and `node --version` in the same shell used for installation. Run `nvm use` in this project before installing or running checks. Do not change global Node defaults to fix this project.
