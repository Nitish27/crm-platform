# Authentication

Milestone 1.3 adds account authentication. It does not create an organization or grant tenant permissions. See [ADR 0003](adr/0003-authentication.md) and [Security](SECURITY.md).

## Try the local flow

1. Run `pnpm env:setup`, `pnpm infra:up`, `pnpm db:generate`, `pnpm db:migrate`, and `pnpm dev` from the project root.
2. Open `http://localhost:5174/sign-up`. Choose a name, email, and password of 15–128 Unicode code points. No arbitrary character classes are required. Passwords are normalized to NFC; spaces are preserved.
3. Find the verification email at `http://localhost:58025`. Mailpit captures all local recipients, including development addresses. Open the link and explicitly confirm verification.
4. Sign in at `/sign-in`. `/settings/security` shows your account and active sessions. Open a separate browser context to create another session, then refresh the list, end an individual session, or confirm your password to end every other session.
5. `/forgot-password` requests a reset email. Its latest link opens `/reset-password`; resetting ends all sessions and requires a fresh sign-in. A confirmation email is queued after the change.

Email-link pages remove the fragment token from the address bar and retain it only in memory. Reopening a link while already on the same page captures the new fragment and resets the flow. Reloading after removal requires reopening the original email. GET requests never verify an address or change a password.

## Browser and API boundaries

Public pages are Overview, Appearance, Interface kit, sign-in/up, verify/resend email, and forgot/reset password. Account security requires a verified authenticated session. Its route guard checks the server before rendering; its API independently checks authentication and session ownership.

TanStack Query owns the current account and in-memory CSRF proof. Native fetch sends same-origin credentials and validates shared Zod responses. Identity, passwords, sessions, and email links are never persisted in browser storage. BroadcastChannel sends only a `changed` notification to other tabs. Tabs refetch their own server state; window focus and passive session checks detect revocation/expiry. Successful logout/reset clears local account data immediately, even if a later request fails.

The session query is shared with the router. Observer remounts cannot cancel its startup promise. Vite explicitly pre-bundles the lazy form dependencies, and production assets have separate lazy account routes. React Hook Form and shared Zod schemas provide labeled validation, while server validation remains authoritative.

## Endpoints

All paths below are relative to `/api/v1/auth`. Bodies are strict JSON objects; unsupported fields are rejected. Every mutation requires the configured exact `Origin`, `Content-Type: application/json`, the HttpOnly CSRF cookie, and a matching signed `X-CSRF-Token` obtained from `GET /session`. The CSRF signature is bound to the current session credential. A stale-token rejection is refreshed/retried once; other errors are not blindly retried.

| Method/path                    | Input                       | Result                                                                                       |
| ------------------------------ | --------------------------- | -------------------------------------------------------------------------------------------- |
| `GET /session`                 | Browser cookies             | 200: safe user/session or null, plus CSRF proof                                              |
| `POST /register`               | `name`, `email`, `password` | 202: generic acknowledgement; registration and verification mail queued atomically           |
| `POST /verify-email`           | `token`                     | 200: verification confirmed, no automatic sign-in                                            |
| `POST /resend-verification`    | `email`                     | 202: generic acknowledgement; replaces unused verification links when eligible               |
| `POST /login`                  | `email`, `password`         | 200: safe session view and rotated HttpOnly cookie; unverified/invalid credentials share 401 |
| `POST /logout`                 | `{}`                        | 200: session revoked, cookie cleared                                                         |
| `POST /forgot-password`        | `email`                     | 202: generic acknowledgement                                                                 |
| `POST /reset-password`         | `token`, `password`         | 200: password updated, reset links and all sessions invalidated; no automatic sign-in        |
| `GET /sessions`                | Authenticated cookies       | 200: only this account's active sessions, with current-session marker                        |
| `DELETE /sessions/:id`         | `{}`                        | 200 for an owned session; foreign/missing IDs return 404                                     |
| `POST /sessions/revoke-others` | `password`                  | 200 after password confirmation; keeps the current session                                   |

Authentication errors use Problem Details with an allowlisted `code` and optional safe field messages. Codes are `INVALID_INPUT`, `INVALID_CREDENTIALS`, `AUTH_REQUIRED`, `INVALID_LINK`, `CSRF_FAILED`, `RATE_LIMITED`, and `SERVICE_UNAVAILABLE`. A 429 response includes `Retry-After`. Responses use `Cache-Control: no-store`, `Vary: Cookie`, and no-referrer. Swagger derives input/output shapes from shared contracts; view it through `/api/docs` on the web origin when exploring cookie/CSRF behavior.

## Passwords, tokens, and sessions

- Argon2id uses 64 MiB, three iterations, one lane, and per-password salts. Registration always performs password hashing, including duplicates. Unknown-user login and email requests perform equivalent password work to reduce timing-based enumeration. Generic responses do not completely eliminate database/network timing differences.
- Password length is checked after NFC normalization using Unicode code points. A separate 512-code-unit raw-input ceiling bounds parsing and supports valid non-BMP characters consistently in registration, login, reset, and password confirmation.
- Session/email credentials use 32 cryptographically random bytes, with SHA-256 digests stored in token columns. Only safe account/session fields enter API responses. Login replaces the previous browser session credential; old credentials are revoked.
- Sessions have an eight-hour absolute and thirty-minute idle limit. Passive `GET /session` checks do not extend idle time. Deliberate authenticated reads/mutations count as activity; the security list refreshes on user request/window focus rather than polling indefinitely.
- Verification links last 24 hours and reset links 30 minutes. Issuance/consumption lock the account row. Conditional updates enforce single use, including concurrent requests. Login rechecks the verified password hash under the same lock, so a reset cannot issue a session from stale password verification.
- Production uses `__Host-crm_session` and `__Host-crm_csrf`: Secure, HttpOnly, SameSite=Lax, Path=/, no Domain. Development HTTP uses `crm_session` and `crm_csrf`. Changing the environment is not a substitute for HTTPS deployment validation.
- Redis limits run atomically in shared account/IP buckets over 15 minutes. Login allows 10 attempts per normalized account and 150 per IP; other throttled operations allow 5 per account, when applicable, and 50 per IP. Bucket subjects are HMAC digests. Redis failure blocks credential operations. Forwarding headers are not trusted by default.

## Email delivery and operations

The additive `MailDelivery` table is a transactional outbox owned by its user. Mail and account/token writes commit together. Pending contents use AES-256-GCM with a mail-specific HKDF key derived from `AUTH_SECRET`. Only digests enter credential columns; the necessary delivery content is encrypted in the outbox and erased after SMTP acceptance.

The API polls once per second, claiming at most ten jobs with an atomic update and a 45-second lease. SMTP timeouts are bounded. Failures retain encrypted content and retry with backoff, up to five attempts. `failedAt`, `attempts`, and `sentAt` expose delivery status without logging recipients or links. A process crash can cause duplicate delivery after lease expiry; token consumption remains single-use.

When SMTP is repaired, an operator can inspect failed rows and selectively requeue them by resetting their attempts/next-attempt time. No queue-management API or public email-preview endpoint exists. Monitor exhausted jobs before production release. Keep the server secret stable across restarts; plan secret rotation with queued-mail retention and explicit session revocation. `pnpm env:setup` preserves an existing valid secret.

Local SMTP uses loopback Mailpit. Production configuration requires HTTPS origin and authenticated SMTP; delivery requires TLS and normal certificate verification. No real production mail or cloud resource has been configured.

## Verification scope

Unit/HTTP and real PostgreSQL integration tests cover strict inputs, CSRF substitution/origins, password hashing/Unicode limits, production cookie flags, generic responses, expiry/replay, concurrent reset, session rotation/ownership/revocation, idle activity, real Redis throttling, and failed SMTP followed by successful Mailpit delivery. Browser suites exercise real email/account flows, keyboard controls, validation, pending/error recovery, cross-tab sign-out, both themes, narrow reflow, and production web bundles. Only generated test accounts in the dedicated `_test` database are cleaned up; application data is not reset.

Milestone 1.4 adds [membership-scoped workspace tenancy/onboarding](TENANCY.md) as a separate module. Sign-in now opens `/workspace`; accounts without memberships enter setup, while account security remains directly accessible. Independent logins start with their earliest membership; selected workspace is a server-session preference. The organization prefix shares the existing Origin/CSRF/no-store boundary and its directory polling is passive.

Milestone 1.5 adds [permission-based collaboration](AUTHORIZATION.md), verified-email invitation acceptance and organization/generation-scoped invitation mail. The account-level invitation prefix shares the existing Origin/JSON/session-CSRF/no-store boundary. Invitation context remains transient across SPA sign-in/up; reopen the original email after a reload. Passive access refresh does not extend idle time.

Manual screen-reader certification, a deployed HTTPS/proxy environment, production SMTP, and full Phase 1 release validation remain pending. Settings/audit/home expansion belongs to milestone 1.6.
