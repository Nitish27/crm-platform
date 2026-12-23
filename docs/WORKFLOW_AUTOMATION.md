# Workflow automation

Open **Workflows** in an active workspace and select **Create workflow**. Choose a trigger, add a condition if needed, and arrange the actions in execution order. Save the draft, review the rule, then select **Enable workflow**. Owners, Admins, and Managers can configure workflows and manage runs.

| Trigger             | When a run is queued                                                                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Lead created        | A lead is added through the Lead form, API, or CSV import. The optional condition checks its initial status.                                                                   |
| Lead status changed | A lead moves to any status but Converted: by hand, in a batch, after a logged call or meeting, or on a scheduled reopen. The optional condition checks the destination status. |
| Deal stage changed  | A deal moves to another stage. The optional condition checks the destination stage type.                                                                                       |
| Scheduled lead      | An enabled rule queues one run for the selected lead at a future UTC date and time. The runner checks the optional lead status when it executes.                               |

Rules saved with the old Working status were changed to Attempting when leads gained the Attempting and Connected statuses. [Leads](LEADS.md)

Lead workflows can assign the lead to a workspace member. Lead and deal workflows can create a follow-up task on the triggering record. Tasks go to the eligible current owner or remain unassigned. An assignment earlier in the rule updates the owner used by subsequent actions. Task due dates use UTC calendar days from execution.

Workflows can queue a signed notification to a configured workspace webhook destination. Check **Integrations → Webhooks** for delivery status. [Webhook destinations](INTEGRATIONS_REPORTING.md#workflow-destinations)

Set a delay in minutes and optionally require approval. An approval appears in **Run history** once its scheduled time and delay have elapsed. Select **Approve run** to release it. Saving changes or pausing a workflow cancels queued runs and pending approvals. Enable the new revision to resume processing future triggers.

Each workspace can configure up to 50 workflows. A rule can contain up to five ordered actions and a delay of up to seven days. Execution and scheduling continue while the API process is running. Queued work persists in PostgreSQL across restarts.

## Run history and retries

Run history shows the scheduled or completion time, status, attempt count, failures, and a link to the record when you have access. Transient failures retry after five and thirty seconds. The third failed attempt leaves the run in **Failed**. For a failed run in the active revision, resolve the cause and choose **Retry run**. A failed action rolls back the whole set of CRM changes and their audit events.

Enabling a workflow records the activating member. Execution checks that member’s current workspace membership and required CRM grants. Approval and retry commands use the logged-in member’s current workflow-management grant. Removing the activating member or changing their grants can fail an existing run. Re-enabling a revised workflow records the new activating member.

## API

The workspace routes use `/api/v1/organizations/:organizationId/workflows`. Reads require `workflows.read`. Writes require `workflows.manage`, the current session’s CSRF token, and the configured web origin. Creating, editing, or enabling rules also checks the CRM grants required by the trigger and actions.

| Method and path                 | Operation                                           |
| ------------------------------- | --------------------------------------------------- |
| `GET /`                         | List workflows                                      |
| `POST /`                        | Save a draft                                        |
| `GET /:id`                      | Read a rule                                         |
| `PATCH /:id`                    | Update the rule using its current revision          |
| `PATCH /:id/state`              | Enable or pause the rule using its current revision |
| `GET /:id/runs`                 | Page through run history using the optional cursor  |
| `POST /:id/runs/:runId/approve` | Approve a pending run                               |
| `POST /:id/runs/:runId/retry`   | Requeue a failed run                                |
