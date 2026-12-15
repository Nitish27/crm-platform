# Natural language CRM search

Open the **All records** page, leave **Record type** on **All records**, and select **Ask in plain language** in an enabled workspace. Enter a question of up to 300 characters and select **Search records**. Review **Interpreted filters**, then select a matching record to open it.

| Example                          | What the CRM searches                                                           |
| -------------------------------- | ------------------------------------------------------------------------------- |
| My open deals closing this month | Open deals assigned to you with an expected close date in the current UTC month |
| Show the newest qualified leads  | Qualified leads ordered by creation time, newest first                          |
| Find contacts named Morgan       | Contacts whose searchable text contains Morgan                                  |
| Show unassigned companies        | Companies without an owner                                                      |

Search covers leads, contacts, companies, and deals you can read. It supports keyword matches, assigned-to-me or unassigned ownership, lead status, deal status, and inclusive expected close dates for deals. Relative close dates use UTC. Results show up to five records per type. Refine the question to narrow results, or use **Search with keywords** for the regular Directory search.

## Local setup

1. Set `OPENAI_API_KEY` and `AI_SEARCH_MODEL` in the root `.env`.
2. Set `AI_SEARCH_WORKSPACES` to a comma-separated list of approved workspace UUIDs. While signed in, find the active workspace ID in the response to `/api/v1/organizations`.
3. Restart the API and open Directory in an enabled workspace. Use the existing database schema.

The provider receives your search phrase, the permitted record types, and the current UTC date. The CRM validates the returned filters and searches its database with your current workspace permissions. The workspace audit event records who requested a search and when. Each enabled workspace can make 20 attempts per rolling hour and 200 per UTC calendar month.
