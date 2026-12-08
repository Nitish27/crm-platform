# Deal risk analysis

Open an active deal and scroll to **Deal risk**. The panel shows the current level, the UTC assessment date, and suggested actions for the factors it found. It refreshes from the CRM when you edit the deal or complete a task. Closed deals display their won or lost outcome.

| Factor                                                  | Points |
| ------------------------------------------------------- | ------ |
| Expected close date has passed                          | 3      |
| One or more unfinished tasks are overdue                | 2      |
| Deal record has gone at least 14 days without an update | 2      |
| Expected close date is missing                          | 1      |
| Amount is missing                                       | 1      |
| Owner is unassigned                                     | 1      |

The CRM adds the applicable points. **Low** is 0–1, **Medium** is 2–3, and **High** is 4 or more. These levels describe the recorded evidence. Close dates and task due dates use UTC days. Task evidence is included when you have Activities read access.

## Optional AI prioritization

When an enabled workspace has a deal with at least two risk factors, select **Prioritize with AI** to see the factors in a suggested order. The provider receives only the factor codes. The order applies to the current evidence, so changes to the deal or its risk factors prompt a fresh review.

1. Set `OPENAI_API_KEY` and `AI_DEAL_RISK_MODEL` in the root `.env`.
2. Set `AI_DEAL_RISK_WORKSPACES` to a comma-separated list of approved workspace UUIDs. Find the active workspace ID in your signed-in response to `/api/v1/organizations`.
3. Restart the API and open an active deal in an enabled workspace. Use the existing database schema.

The assessment is available with deal and pipeline read access. Each enabled workspace can make 20 AI prioritization attempts per rolling hour and 200 per UTC calendar month. The workspace audit history records who requested prioritization and when.
