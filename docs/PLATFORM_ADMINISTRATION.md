# Platform administration

Visit `/platform` or open **Platform administration** from the workspace menu or search. The console shows workspace and subscription counts, a searchable workspace inventory, background operations, and recent operator actions. Search by name or slug and filter by workspace status. Open a workspace to review its billing state, resource counts, operational controls, and audit events.

## Grant operator access

Use a verified account for each operator. While signed in as that account, open `/api/v1/auth/session` on the CRM's web origin and copy `user.id`. Configure the account IDs on the API server. For local development, put the following variable in the project root `.env`, replacing the example UUIDs, then restart `pnpm dev`.

```dotenv
PLATFORM_OPERATORS='[{"userId":"8b404049-e08f-412e-bd13-d52c6ef40a93","role":"SUPPORT"},{"userId":"cba4e3c3-6858-41df-b00a-db140d24f0b4","role":"ADMIN"}]'
```

| Role      | Access                                                                                                   |
| --------- | -------------------------------------------------------------------------------------------------------- |
| `SUPPORT` | Read the platform overview, workspace summaries, billing status, queue counts, and operator audit events |
| `ADMIN`   | All support reads plus workspace operations and billing support actions                                  |

The default value is `[]`. Each entry takes a unique account UUID and one role. Workspace roles grant access within their own workspace. The platform console uses its own role directory and exposes summaries across workspaces without access to CRM records, email contents, payment details, or workspace sessions. To revoke access, remove the account from `PLATFORM_OPERATORS` and restart the API. Apply the same directory to every API instance.

## Workspace operations

Every change requires a reason and records the operator, workspace, action, and time. The API rejects stale actions if another operator changed the workspace. Review the current workspace state before confirming again.

| Action                            | Effect                                                                                                                                                                                                                                                         |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Suspend workspace                 | Blocks members and invitation recipients from accessing the workspace. Holds queued workflow runs, scheduled snapshots, workspace email, and outgoing workflow webhooks. Account sign-in and recovery continue. The workspace remains listed as **Suspended**. |
| Restore workspace                 | Enables workspace access again and makes eligible jobs available to their workers. Any separate report or webhook pause stays in effect.                                                                                                                       |
| Pause or resume scheduled reports | Holds or releases automatic snapshot refreshes, keeping the original next-run time. Members with the required permissions can run reports manually while the workspace is active.                                                                              |
| Pause or resume webhook delivery  | Holds or releases outgoing workflow deliveries, preserving retry counts and deadlines. Workflows can continue to queue deliveries in an active workspace.                                                                                                      |
| Extend trial by 7 days            | Extends a currently active CRM trial once per workspace.                                                                                                                                                                                                       |
| Refresh subscription              | Reads the mapped customer's subscription from Stripe and reconciles the workspace billing state. Available when Stripe and the workspace customer are configured. [Billing](BILLING.md)                                                                        |

A pause takes effect for work the worker has yet to start. SMTP or webhook requests already in flight can complete. On resume, jobs still undergo current permission, entitlement, and expiry checks. Stripe subscription events continue to reconcile billing during suspension.

**Pending** counts include both ready and future jobs, including held jobs and workflow runs awaiting approval. **Needs attention** counts failed workflow, email, and webhook jobs and scheduled reports without a next run. These counts include retained failures. The platform email count includes account and workspace mail. Workspace detail includes that workspace's mail only.

## API

`/api/v1/platform` has verified-session endpoints for role discovery, the overview, a cursor-paginated workspace list, individual workspace details, and administrator actions. Mutations require the same origin and session-bound CSRF proof as the CRM. [Authorization](AUTHORIZATION.md)
