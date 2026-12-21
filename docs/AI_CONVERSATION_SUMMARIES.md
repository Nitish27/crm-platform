# AI conversation summaries

Open a lead, contact, company, or deal in an enabled workspace. In its **Activity** section, open **More ways to add** and choose **Summarize conversation**, paste a text conversation, and select **Generate summary**. Review the recap, key points, and action items. Edit the note title or text and select **Save summary note** to add it to the timeline. Action items are recorded as note text.

The model receives the pasted text. Paste only material you can share with the configured provider. The CRM keeps the source and editable draft in the open dialog. Saving writes only the approved note. If the record changes while you are drafting, generate a fresh summary for the current record.

## Enable summaries

Set the following in the API environment. For local development, add the settings to the root `.env` and restart the API.

| Variable                | Value                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------- |
| `OPENAI_API_KEY`        | Server key for the approved OpenAI project. The email assistant can share the key. |
| `AI_SUMMARY_MODEL`      | A Responses API model ID that supports Structured Outputs                          |
| `AI_SUMMARY_WORKSPACES` | Comma-separated UUIDs for approved workspaces                                      |

Sign in and read `activeOrganization.id` from `/api/v1/organizations` on the CRM web origin. Add the UUID to the workspace list. Keep the list consistent across API instances. [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)

## Access and limits

Generation and approval require `activities.read`, `activities.write`, and the normal grants for the parent record. The API checks the session and record revision before and after generation and again before first approval. It ties each draft to the original member and record. Repeating a saved approval reuses the note.

The assistant accepts 30 to 10,000 characters of plain text. Each enabled workspace can request up to 20 summaries in a rolling hour and 200 per UTC calendar month. Failed provider attempts count toward the limit. Audit history records the requesting member, record, and generation or save outcome. The approved text uses the existing CRM note and audit schema. [Activities](ACTIVITIES.md)
