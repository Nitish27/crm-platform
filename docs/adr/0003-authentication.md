# ADR 0003 — Cookie sessions and account recovery

Date: 2026-11-26. Status: accepted within the authorized milestone 1.3.

Use the supplied specification's opaque server-managed sessions. Generate 32 random bytes per session/email token, store SHA-256 digests in PostgreSQL, and put sessions only in HttpOnly cookies. Require verified email before session issuance. Apply an eight-hour absolute and thirty-minute idle timeout, rotate credentials at login, and revoke all sessions after password reset. Account/session operations enforce server ownership; organization access remains a later boundary.

Use Argon2id with 64 MiB, three iterations and one lane, per-password salts, and a 15–128-character policy without arbitrary character classes. Registration/recovery responses are generic; rate limiting combines IP and normalized-account buckets in Redis. Compare unknown-user passwords against an equivalent dummy hash. Validate JSON bodies against strict shared Zod contracts.

Protect all account mutations, including anonymous login/registration, with configured exact Origin, JSON content type, and a session-bound signed double-submit CSRF token. Use Node's HMAC-SHA-256 and timing-safe comparison. Production cookies use the `__Host-` prefix, Secure, HttpOnly, SameSite=Lax, Path=/ and no Domain; local HTTP uses distinct unprefixed names. Authentication responses use no-store and no-referrer.

Email links contain fragment tokens, removed from the browser URL when captured. GET never changes account state; explicit POST confirmation consumes a token atomically. Verification links last 24 hours and reset links 30 minutes. Password reset does not create a session. Issuance/reset transactions lock the user row to serialize credential changes and prevent concurrent replay or stale-password login.

Use a PostgreSQL transactional outbox for SMTP delivery, with encrypted pending contents, leases and bounded retries. Standard AES-256-GCM protects queued mail; the key is derived with HKDF from the required random server secret and a mail-specific context. Token records store hashes; the necessary delivery payload is encrypted and erased after success. This adds a small delivery table but keeps account responses independent of SMTP availability, avoids plaintext queued secrets, and survives restarts. No Redis jobs containing plaintext links or in-memory-only delivery queue is used.

References: [OWASP authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html), [recovery](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html), and [Nodemailer SMTP](https://nodemailer.com/smtp).
