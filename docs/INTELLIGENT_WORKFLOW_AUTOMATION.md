# Intelligent workflow automation

In an enabled workspace, open **Workflows → Draft with AI**. Enter a request of up to 500 characters and select **Generate draft**. Review the name, trigger, condition, delay, and actions in the workflow editor.

| Example                                                                                 | Result                                                                                            |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| When a lead becomes qualified, assign it to me and create a follow-up task due tomorrow | A lead status change to Qualified, assignment to the signed-in member, then a task due in one day |
| When a deal is lost, wait two hours and create a task to review the loss reason         | A deal stage change to Lost, a 120-minute delay, and a task on the deal                           |

AI drafting supports lead creation, lead status changes, and deal stage changes. You can request up to five ordered actions and a delay of up to seven days. The available actions are creating a follow-up task and assigning a lead to yourself. Choose **Create workflow** for the full manual builder, including scheduled leads and configured webhook destinations. [Workflow automation guide](WORKFLOW_AUTOMATION.md)

**Require approval before actions run** is selected on each generated draft. Select **Save draft** to store a paused workflow. After reviewing the saved rule, select **Enable workflow** to receive future matching events. With approval selected, release each ready run through **Run history → Approve run**.

## Local setup

1. Set `OPENAI_API_KEY` and `AI_WORKFLOW_MODEL` in the root `.env`.
2. Set `AI_WORKFLOW_WORKSPACES` to a comma-separated list of approved workspace UUIDs. Find the active workspace ID in your signed-in response to `/api/v1/organizations`.
3. Restart the API and open Workflows in an enabled workspace. Use the existing database schema.

The provider receives the request and the member's allowed trigger and action types. The CRM resolves assignments to the current membership and verifies the draft against the standard workflow schema and permissions. Each enabled workspace can make 20 drafting attempts per rolling hour and 200 per UTC calendar month. The audit event records who requested the draft and when.
