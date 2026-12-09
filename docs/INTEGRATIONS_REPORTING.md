# Integrations and reporting

Select **Reports** or **Integrations** in an active workspace. Owners, Admins, and Managers can save reports, configure schedules, manage templates and meetings, and send CRM emails. Other workspace roles can read the pages according to their underlying CRM grants.

## Build a report

Choose a dataset and a rolling 7-, 30-, or 90-day UTC period. Preview the data, save the configuration, and pin up to six reports to the workspace dashboard. Each pinned card opens the full report. Use **Download CSV** on a live report or its latest scheduled snapshot. CSV values that could be interpreted as spreadsheet formulas are escaped.

| Dataset            | What it measures                                                                                                                                                                   |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lead sources       | Leads created in the period, grouped by recorded source. The first 100 sources are ranked by lead count.                                                                           |
| Lead conversion    | Current statuses of leads created in the period, including converted leads.                                                                                                        |
| Team deal outcomes | Currently won or lost deals with a recorded close date in the period, grouped by the current owner’s team memberships. A deal with an owner in multiple teams counts in each team. |
| Workspace activity | Notes, tasks, tags, and attachments created in the period.                                                                                                                         |

Daily and weekly schedules generate the latest snapshot at midnight UTC on their scheduled days. Snapshots are available in **Latest snapshot**. The scheduler checks the saving member’s current grants before every run. If those grants lapse, an authorized manager can save the report again to resume scheduling. The API generates one current snapshot when it catches up after downtime.

## Email and calendar

Create a plain-text email template with optional `{{firstName}}`, `{{lastName}}`, and `{{workspace}}` fields. Select a workspace contact and review the rendered message before sending. The encrypted outbox uses the deployment’s SMTP connection and checks the recipient address and sender’s grants before delivery. Recent email shows queued, accepted, and failed deliveries. The workspace can queue up to 100 contact emails per hour.

Use **Calendar** to schedule, edit, or cancel a meeting. Enter the meeting times in UTC and optionally link a workspace contact. **Download .ics** exports the event for import into a calendar application. Updated and cancelled files reuse the event ID and increment the sequence. The format follows iCalendar. [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545)

The provider connections for this milestone are SMTP delivery and iCalendar file import. Direct Gmail and Microsoft 365 mailbox connections and automatic calendar synchronization remain future integrations.

## Workflow destinations

An operator can supply `WEBHOOK_TARGETS` as a JSON array in the API environment. Each entry has `organizationId`, `key`, `label`, `url`, and `secret` fields.

- Use the workspace UUID and a stable key such as `crm-events`.
- Set an HTTPS URL with a public IPv4 address or DNS record. Local development can use HTTP at `127.0.0.1` for a test receiver.
- Use a unique, random 32-byte signing secret encoded in lowercase hexadecimal. Keep it in the deployment’s secrets store.

In **Workflows**, add a **Send webhook** action and choose the authorized destination. The workflow queues the delivery with its CRM changes. **Integrations → Webhooks** shows delivery status after the request finishes. Redirects are rejected. Failed attempts are retried up to five total attempts with a stable delivery ID.

The JSON body contains the workflow, run, workspace, record, and delivery identifiers, plus the event and queue time. The receiver should validate `X-CRM-Signature` against the HMAC-SHA256 of `X-CRM-Timestamp + "." + rawBody` using the configured secret bytes. The header value is prefixed with `sha256=`. Check timestamp freshness and deduplicate with `X-CRM-Delivery` before processing.
