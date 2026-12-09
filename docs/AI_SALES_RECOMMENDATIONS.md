# AI sales recommendations

Open **Sales**, apply a report month and currency, and select **Generate recommendations**. The panel is available in enabled workspaces to members with Sales, Deals, and Pipelines read access.

The CRM reviews up to 24 open deals in the selected currency that close by the end of the selected month or have no close date. It checks for past or missing close dates, missing amounts, unassigned deals, and deals without an update for at least 14 days. Members with Activities read access can also see recommendations based on overdue incomplete tasks. Dates use UTC.

The model ranks up to five actions using temporary deal numbers and the applicable signal codes. Deal names, actual IDs, task descriptions, and customer details stay in the CRM. The API validates the selected signals and checks the current records and permissions before returning the recommendations.

Select a deal name to open the record. Members with Activities read and write access can select **Draft task** to review or edit the title, details, and due date. Select **Add task** to save the follow-up to the deal and assign it to yourself.

## Local setup

1. Set `OPENAI_API_KEY` and `AI_SALES_MODEL` in the root `.env`.
2. Set `AI_SALES_WORKSPACES` to a comma-separated list of approved workspace UUIDs. While signed in, find the active workspace ID in the response to `/api/v1/organizations`.
3. Restart the API and open **Sales** in an enabled workspace. This feature requires no database migration.

Each enabled workspace can make 20 generation attempts per rolling hour and 200 per UTC calendar month. The API records generation attempts in the workspace audit history. Empty selections make no model request and use none of the budget.
