# Settings, notifications and audit history

Milestone 1.6 implements personal settings, workspace General, actual team assignment alerts, searchable history and the Phase 1 home. [ADR 0006](adr/0006-settings-audit.md) records the scope. CRM remains pending; release validation is milestone 1.7.

## Settings and revisions

`/settings/profile` edits display name. Verified email is read-only; password recovery and session controls remain in `/settings/security`. There is no email-change or avatar-upload flow.

`/settings/preferences` saves English formatting locale (`en`, `en-US`, `en-GB`), an IANA time zone and optional in-app team assignment notifications. Locale controls formatting, not interface translation. Home, history and notification timestamps consume these preferences. Workspace views use workspace regional defaults until the person reviews their own preferences. Security, verification, recovery and invitation email are essential messages and have no optional switch.

Appearance controls remain immediate device choices, including before sign-in. The explicit **Save current choices as account defaults** action saves theme/sidebar defaults. Saved defaults apply after account/session resolution or a change to those saved defaults; a regional preference refresh does not overwrite a later device choice. Accounts without saved appearance defaults retain the current device look. Browser persistence contains only theme/sidebar choices, never identity, credentials or notification data. Blocked storage retains session-only behavior.

`/settings/workspace` reads General for current members with `organization.read`. Editing name, unique identifier, default time zone and formatting locale requires `organization.update` (Owner/Admin by default). No custom role definition editor is exposed.

Profile, account preferences and workspace settings have separate nonnegative revision counters; account appearance shares the preferences revision. A mutation supplies the revision from the form's original values. Under the existing acting-account→organization lock discipline, a stale value returns `409 SETTINGS_CONFLICT`. The form retains the draft until **Discard draft and reload** succeeds. Reload/network errors retain drafts. General keeps an ephemeral draft above same-scope tenant refreshes, discarding it on actual account/workspace/grant changes or access denial. Nothing persists that draft in browser storage. Successful saves can advance the revision without duplicating semantic audit events.

## HTTP surface

All paths start with `/api/v1`. Verified opaque-cookie authentication and no-store responses apply. Every mutation requires configured exact Origin, JSON and current session-bound `X-CSRF-Token`. Unknown identity/scope fields are rejected. Workspace context is membership-derived; repositories repeat current grants in scoped data queries.

| Method/path                                                  | Purpose / grant                                                |
| ------------------------------------------------------------ | -------------------------------------------------------------- |
| GET `/settings/account`                                      | Own profile/preferences, passive                               |
| PATCH `/settings/profile`                                    | Own display name + profile revision                            |
| PATCH `/settings/preferences`                                | Own regional/notification values + preferences revision        |
| PATCH `/settings/appearance`                                 | Explicit own appearance defaults + preferences revision        |
| GET `/organizations/:organizationId/settings`                | General, `organization.read`                                   |
| PATCH `/organizations/:organizationId/settings`              | General + revision, `organization.update`                      |
| GET `/settings/notifications`                                | Own currently authorized alerts, passive                       |
| POST `/settings/notifications/:notificationId/read`          | Acknowledge owned authorized alert, JSON `{}`                  |
| GET `/settings/activity`                                     | Own private account history                                    |
| GET `/organizations/:organizationId/audit`                   | Workspace history, `audit.read`                                |
| GET `/organizations/:organizationId/home`                    | Actual scoped home, `organization.read`                        |
| PUT/DELETE `/organizations/:organizationId/onboarding/:step` | Skip/restore own optional step, `organization.read`, JSON `{}` |

Notification/audit lists accept bounded `q`, `cursor`, `limit` (1–50; UI 20). Audit also accepts a closed `action` and ISO `from`/`to`, inclusive and ordered. UI date filters explicitly use UTC boundaries; timestamps display in the person's selected zone. Audit pages descend by time, breaking ties by ascending ID to match the timeline index. Cursors must belong to the same scope and active filters. They are positions in live history, not immutable export snapshots.

## Real notifications and home

A new assignment by another person creates one recipient-owned notification in the team membership transaction, provided the recipient has not opted out. Self-assignment and replay do not create alerts. Opt-out affects future alerts; existing ones remain. Reads/acknowledgements require current recipient membership and `teams.read`. Compound recipient `(organizationId, membershipId, userId)` and team foreign keys prevent misaddressed/cross-tenant records. Membership/team deletion cascades alerts. Opening an alert first selects its organization on the server, then opens the team.

The Workspace view of Home derives permitted member, team and open invitation counts, at most five people and at most five recent workspace events from real rows. `audit.read` is required for activity; lower roles get no event payload. Home query keys include current grants so changed authority does not reuse the previous activity response. No CRM or revenue metrics are fabricated.

Verified account and workspace steps are complete. Preferences review, collaborators, a first team and General review are optional, with permission-aware actions. Skip/restore is per organization membership. Real completion outranks a saved skip. Pending invitations can satisfy the collaborators step for authorized inviters. Optional setup actions create private account history rather than broadcasting someone's personal setup choices to their workspace.

## Audit coverage and privacy

The closed action catalog in `packages/contracts/src/audit.ts` covers successful account registration/verification/password reset; sign-in/out and session revocation; profile/preferences/appearance; personal optional setup; workspace creation/General review/update; invitations queued/resent/revoked/accepted; member roles/removal; teams and assignments. Invitation events describe queueing, not SMTP delivery. Failed attempts and credential-link requests do not create success events attributed to an unverified requester. No-op/replay does not duplicate semantic changes.

Every event is awaited inside the domain transaction. Audit failure rolls back the business write, including associated notifications. A database check requires exactly one account or organization scope. Actor/resource name snapshots preserve useful history after changes/deletion. Metadata permits only field names, closed roles and counts; it excludes passwords, session/CSRF/link secrets, token hashes, recipient email, user-agent and raw request bodies. Presenters return human labels and sanitized details, never arbitrary stored JSON. Legacy/unknown metadata is not forwarded.

Account history is derived from the authenticated user, never a caller-supplied account ID. Workspace history requires `audit.read` (Owner/Admin by default) in guards and data predicates. There is no history update/delete endpoint. Application writes are append-only; this does not provide WORM storage or protection against a privileged database administrator. Organization history can outlive a deleted actor; account-owned rows cascade with account deletion. No account/organization deletion product API is exposed.

Audit/notification retention, archival, privileged storage controls, production monitoring and measured large-data search performance remain release/operations work. Current case-insensitive substring search is bounded in response size but is not a full-text search index.

## Browser synchronization and verification

Queries are account/organization keyed and abort obsolete reads. Authentication changes clear private caches. Workspace changes retain the existing cancellation/removal/remount boundary. Settings broadcasts contain only `changed`; other tabs refetch server values while forms retain their original drafts/revisions. Appearance save callbacks remain bound to their initiating account. Passive account settings, notifications, session, directory and access polling do not extend idle sessions. API authorization is immediate; other accounts' open views refresh grants on focus or the next sixty-second access check.

Integration scenarios cover scoped CRUD, revisions/concurrency, active-session/grant rechecks, notification ownership/opt-out/constraints, derived home/checklist, atomic audit rollback, sanitized history and scoped filter/cursors. Browser scenarios cover real saves/reloads, stale/network recovery, same-scope and actual-scope changes, delayed save/account switching, actual notifications/opt-out/read/open, audit filters/paging, home progress, locale/time-zone consumption, keyboard/portal focus, automated accessibility, both themes and 320px reflow. Exact final results are recorded in [Progress](PROGRESS.md) and [review](SETTINGS_AUDIT_REVIEW.md).
