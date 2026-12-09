# AI-generated reports

In an enabled workspace, open **Reports → Generate with AI**. Enter a request of up to 300 characters and choose **Generate report**. Review the selected dataset, date range, and live results in the report builder. You can change the dataset or date range and select **Preview report** to update the results.

| Example                                                        | Dataset            |
| -------------------------------------------------------------- | ------------------ |
| Show lead sources for the last 7 days                          | Lead sources       |
| Show the current statuses of leads created in the last 30 days | Lead conversion    |
| Show won and lost deals by team for the last 90 days           | Team deal outcomes |
| Count workspace activities for the last 7 days                 | Workspace activity |

The builder supports rolling periods of 7, 30, and 90 UTC days. The default is 30 days when you omit the period. Report generation uses the same dataset permissions as manual reports. For details on how each dataset is calculated, see the [reporting guide](INTEGRATIONS_REPORTING.md#build-a-report).

With `reports.manage`, you can rename the draft, pin it to the workspace dashboard, enable an eligible snapshot schedule, and select **Save report**. Open a saved report to download its live data or latest snapshot as CSV.

## Local setup

1. Set `OPENAI_API_KEY` and `AI_REPORT_MODEL` in the root `.env`.
2. Set `AI_REPORT_WORKSPACES` to a comma-separated list of approved workspace UUIDs. While signed in, find the active workspace ID in the response to `/api/v1/organizations`.
3. Restart the API and open Reports in an enabled workspace. Use the existing database schema.

The provider receives your request and the available dataset codes. The CRM calculates the counts and builds the preview using the same data as a manual report. Each enabled workspace can make 20 generation attempts per rolling hour and 200 per UTC calendar month. The workspace audit event records who requested generation and when.
