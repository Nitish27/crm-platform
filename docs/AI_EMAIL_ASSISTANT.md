# AI email assistant

In an enabled workspace, open **Integrations → Email → Draft with AI**. Choose a contact, purpose, and tone. Write a short brief with the facts to include, then select **Generate draft**. Review the recipient, subject, and body. Edit the text and select **Send reviewed email** to queue delivery. **Recent email** shows the send status.

The assistant supports introductions, follow-ups, and meeting requests. The brief, purpose, and tone go to the configured model. The CRM adds the contact's greeting locally and uses the current contact email address for delivery. Keep the brief limited to facts you intend to share with the provider. Review factual claims, dates, and commitments before sending.

## Enable drafting

Set these variables in the API environment. For local use, put them in the project's root `.env` and restart the API.

| Variable              | Value                                                          |
| --------------------- | -------------------------------------------------------------- |
| `OPENAI_API_KEY`      | Server-side API key for the approved OpenAI project            |
| `AI_EMAIL_MODEL`      | Model ID that supports Structured Outputs in the Responses API |
| `AI_EMAIL_WORKSPACES` | Comma-separated UUIDs of approved workspaces                   |

While signed in to a workspace, read `activeOrganization.id` from `/api/v1/organizations` on the same web origin. Add that UUID to the deployment's workspace list. Drafting is disabled by default. Set the approved workspace list consistently across API instances. [OpenAI developer quickstart](https://developers.openai.com/api/docs/quickstart) · [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)

## Access, limits, and delivery

Draft generation and reviewed sends require both `integrations.manage` and `contacts.read`. Generation checks the contact and grants before and after calling the model. The model returns structured subject and body text. Drafts and edits live in the open dialog until the user approves a send. Audit entries record generation attempts and queued emails using safe labels.

Each enabled workspace can request up to 20 drafts in a rolling hour and 200 per UTC calendar month. Failed model requests count toward the limit. For delivery, the existing workspace mail quotas and SMTP outbox apply. The outbox encrypts the reviewed text and checks the recipient address and the sender's grants before delivery. Retrying the same send request reuses its delivery record.

Run `pnpm db:migrate` on an existing database. The mail migration supports reviewed email alongside saved-template sends and preserves existing delivery records.
