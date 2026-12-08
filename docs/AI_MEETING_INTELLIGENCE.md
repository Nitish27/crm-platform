# AI meeting intelligence

Open **Integrations → Calendar** and choose **Meeting recap** on a completed meeting. Paste a transcript or select an MP3 or WAV clip up to 4 MiB and choose **Transcribe audio**. Read and correct the transcript before choosing **Generate recap**. Review the overview, key points, decisions, and action items, then edit the text and select **Save recap**. The Calendar shows the latest approved recap on that meeting.

Transcription sends the selected clip to the configured OpenAI project. Recap generation sends the transcript text. Share only material you have permission to send to the provider. The CRM keeps the audio and transcript in the open dialog and stores the approved recap. Action items remain part of the recap text. [OpenAI file transcription](https://developers.openai.com/api/docs/guides/speech-to-text)

## Enable meeting intelligence

Set the following in the API environment. For local development, put the values in the root `.env`, run `pnpm db:migrate`, and restart the API.

| Variable                | Value                                                                                               |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| `OPENAI_API_KEY`        | Server key for the approved OpenAI project. AI email and conversation summaries can share this key. |
| `AI_MEETING_MODEL`      | A Responses API model that supports Structured Outputs                                              |
| `AI_MEETING_WORKSPACES` | Comma-separated UUIDs of approved workspaces                                                        |

Use `activeOrganization.id` from `/api/v1/organizations` on the CRM web origin to find the workspace UUID. The transcription adapter uses `gpt-transcribe`. The recap adapter uses the configured text model. [Audio API](https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create) · [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)

## Access and limits

Reading recaps requires `integrations.read` and `contacts.read`. Transcribing, drafting, and approving also require `integrations.manage`. The API checks the current meeting and membership before and after each provider request. Approval uses the original meeting revision and saves the recap and audit event together. Submitting the same approval again reuses the saved result. Updating the meeting after approval leaves the recap available and marks it as older than the meeting.

The transcript field accepts 30 to 16,000 characters for recap generation. Use a shorter clip or paste an excerpt if the returned transcript exceeds the limit. Each enabled workspace can request up to 20 audio transcriptions and 20 recap drafts per rolling hour, and 200 of each per UTC calendar month. Failed provider attempts count toward these limits.
