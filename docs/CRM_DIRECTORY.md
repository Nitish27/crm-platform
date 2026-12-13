# Contacts and Companies

Milestone 2.1 adds searchable workspace directories at [Contacts](http://localhost:5174/contacts) and [Companies](http://localhost:5174/companies). Create a company, add a contact, and select that company in the contact form. From a company record, **View contacts** opens the contact directory filtered to that company. The company link on a contact takes you back to its record.

Apply the additive CRM migration before starting the app.

```bash
pnpm db:migrate
pnpm dev
```

## Workspace permissions

| Action                                 | Owner | Admin | Manager | Member | Viewer |
| -------------------------------------- | ----- | ----- | ------- | ------ | ------ |
| Read and search contacts and companies | Yes   | Yes   | Yes     | Yes    | Yes    |
| Add, edit, link, or unlink records     | Yes   | Yes   | Yes     | Yes    | —      |
| Delete records                         | Yes   | Yes   | —       | —      | —      |

The migration adds eight explicit grants and backfills existing workspace roles. New workspaces receive the same defaults. Each request resolves the signed-in user's actual membership in the addressed workspace. The API repeats current grants on reads and rechecks them in mutation transactions.

Company names on contacts and linked-contact counts on companies require read access to the related record type. The database enforces the contact-to-company link with a compound foreign key on organization and company. A company with linked contacts can be deleted once those contacts have been moved, unlinked, or deleted.

## API

Each resource uses the same operations under `/api/v1/organizations/{organizationId}/contacts` and `/api/v1/organizations/{organizationId}/companies`.

| Method | Suffix     | Request                                                                                                                                            |
| ------ | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | collection | Optional `q`, `cursor`, and `limit` of 1–50. Contacts also accept a visible `companyId`.                                                           |
| GET    | `/{id}`    | Returns the workspace-scoped record and current revision.                                                                                          |
| POST   | collection | Company `name`, plus optional `industry` and `website`. Contact `firstName`, plus optional `lastName`, `email`, `phone`, `title`, and `companyId`. |
| PATCH  | `/{id}`    | Current `revision` and changed fields. Omitted fields keep their values. Set `companyId` to `null` to unlink.                                      |
| DELETE | `/{id}`    | JSON object containing the current `revision`.                                                                                                     |

All writes require a verified session, same-origin JSON, and the current session-bound CSRF header. Search is case insensitive. Cursors must belong to the current workspace, search and filter. A foreign record or company link returns the same 404 as a missing one. A stale edit or delete returns 409 with `CRM_RECORD_CONFLICT`. Reopen the edit form to load the latest version.

Contact and company create, update, and delete events are written in the same transaction as the record change. Events include the action, record ID, and a generic resource label. The contact's name, email, phone, and job title are excluded from audit entries. Exact duplicate data is allowed at this stage. Use Directory for exact duplicate review, CSV import and export, and typed custom fields. [Directory extensions](DIRECTORY_EXTENSIONS.md) A deal can link to a contact or company from this directory. Deleting a related record clears its deal link. [Deals and pipelines](DEALS_PIPELINES.md) Use **Change owner** on a record or filter the directory by owner. [Leads and ownership](LEADS.md)
