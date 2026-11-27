# Authentication review

Reviewed: 2026-11-27. Scope: milestone 1.3 and its integration with the existing shell, diagnostics, schema, local infrastructure and CI. This is local implementation verification, not a deployed-production security certification.

## Coverage and evidence

| Boundary                | Review/evidence                                                                                                                                                            |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public account requests | Strict shared schemas, generic registration/resend/recovery, equivalent password work for missing accounts, real Redis limits                                              |
| Mutation proof          | Exact configured Origin, JSON, matching cookie/header and session-bound HMAC; missing/forged/mismatched values rejected by HTTP/unit cases                                 |
| Passwords               | Salted Argon2id, NFC normalization, Unicode code-point limits and non-BMP login compatibility tested                                                                       |
| Credentials             | Random 256-bit values, hashed token columns, safe response presenters, no browser persistence, no credential/body/query logging                                            |
| Session lifecycle       | Rotation, absolute/idle expiry, passive-versus-active checks, logout/reset revocation and stale browser-state clearing tested                                              |
| Session ownership       | Anonymous access denied; changing a session ID cannot revoke another account's session; password confirmation protects revoke-others                                       |
| Email links             | Configured-origin fragment links, explicit POST, expiry/single use and concurrent-reset winner tested; same-page capture and replay tested in browsers                     |
| Mail delivery           | Atomic outbox writes, AES-GCM/HKDF, claim/lease/backoff, real SMTP failure/retry, content erasure and safe diagnostics                                                     |
| UI                      | Existing named exports/feature folders/shared primitives, TanStack Query server state, React Hook Form/Zod fields, real pending/error/success states and responsive themes |
| Integration             | Original 48 browser cases preserved; 64 cases pass in each web mode; 30 unit/HTTP and 16 real database cases pass                                                          |
| Dependencies            | Three tooling advisories fixed; final full scan has zero advisories. Node 24/Prisma/Jest/build checks pass with overrides                                                  |
| Isolation               | Additive migration only; `_test` URL validation before test clients/startup/cleanup; cleanup limited to the run's generated accounts                                       |

## Findings resolved

No unresolved Critical/High findings were identified within the tested local milestone scope. Resolved issues include router/session cancellation on reload, lazy dependency initialization, same-route email-link handling, duplicate alerts, narrow-screen sign-in naming, color-only inline-link distinction, Unicode password length, and stale browser identity after acknowledged sign-out/reset.

Authorization review distinguishes account ownership from tenancy: `SessionGuard` verifies a user, while organization context and permission enforcement remain unimplemented. Future cookie-authenticated mutations outside `/auth` must reuse the existing Origin/CSRF boundary. Existing cross-organization foreign-key tests continue to pass.

## Limits and next review

Production HTTPS/proxies/cookie delivery, external SMTP, database backup/restore, expired-record/failed-mail retention, delivery monitoring, and the complete Phase 1 acceptance/security review remain in deployment/release work. Manual VoiceOver/NVDA and native zoom were not performed. Automated axe checks cover tested rules/states; screenshot review covers representative desktop/mobile views. Re-run the dependency/security review at milestone 1.7 and whenever dependencies or credential boundaries change.

Milestone 1.3 is locally verified. Production release awaits the remaining Phase 1 milestones.
