# CRM assistant

In an enabled workspace, open **Directory → Ask AI assistant**. Ask a question of up to 500 characters. The assistant plans up to three read-only lookups and shows the results under **Sources**.

| Example                                                              | Sources                                                      |
| -------------------------------------------------------------------- | ------------------------------------------------------------ |
| Find contacts named Morgan and show lead sources for the last 7 days | A contact lookup and a lead source report                    |
| Find my deals and show team deal outcomes for the last 30 days       | An ownership-filtered deal lookup and a team outcomes report |
| Show workspace activity for the last 7 days and the last 90 days     | Two activity reports with their date ranges                  |

Directory lookups support leads, contacts, companies, and deals. Each lookup can search by keywords and filter to records assigned to you or unassigned. It shows up to five matches and links to each record. Reports use the existing lead sources, lead conversion, team outcomes, and activity datasets with 7-, 30-, or 90-day UTC periods. Each result previews up to eight rows. [Reporting guide](INTEGRATIONS_REPORTING.md#build-a-report)

The model plans the lookups from your question and the available record and report types. The CRM runs the lookups and supplies the displayed records and counts. The assistant uses your current workspace permissions for every source.

## Local setup

1. Set `OPENAI_API_KEY` and `AI_ASSISTANT_MODEL` in the root `.env`.
2. Set `AI_ASSISTANT_WORKSPACES` to a comma-separated list of approved workspace UUIDs. Find the active workspace ID in your signed-in response to `/api/v1/organizations`.
3. Restart the API and open Directory in the enabled workspace. Use the existing database schema.

The workspace can make 20 assistant requests per rolling hour and 200 per UTC month. Its audit event records who requested the assistant and when.

The **Support tickets** section appears when a workspace owner has approved the configured MCP support connector. Search terms entered there go to the connector and matching tickets appear directly in the assistant. [MCP integrations](MCP_INTEGRATIONS.md)
