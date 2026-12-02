# Directory extensions

Open **Directory** from the sidebar or command palette. **All records** searches the leads, contacts, companies, and deals you can read. Results show the first five matches per record type. Choose a type to see its paged table, sort by name or creation time, and filter by owner, exact tag, or typed custom field.

## Custom fields and views

Owners, Admins, and Managers can add text, number, date, yes/no, and select fields for each supported record type. Use **Manage custom fields** to rename, archive, or restore a field. Archiving hides the field and retains its data. Create a new field when you need a different type or list of choices.

Edit the values from a directory row or the record's **Custom fields** panel. The **Columns** control includes active custom fields. **Save view** stores the current search, filters, sorting, and columns for your workspace membership. You can apply, update, or delete your own views. Restored views apply filters for fields that are currently active.

## Bulk changes

Select up to 50 records. **Tag selected** adds one tag to the whole selection and skips existing matches. **Assign selected** assigns or clears an owner for the whole selection when you have the record update and assignment grants. The API checks all selected revisions and workspace references before committing the batch.

## CSV

Choose one record type before importing or exporting. **Import CSV** provides a template with standard CRM columns. Choose a UTF-8 CSV file or paste its content. Preview checks required fields, formats, and permitted same-workspace references. Correct any row errors and preview again. Import revalidates the batch under the workspace lock and commits all rows together.

Imports accept up to 100 data rows and 24,000 characters. Exports apply the active search, filters, and sort order and include up to 500 rows. Both use the standard columns listed in the template. Company, contact, pipeline, and stage IDs in those columns refer to existing workspace records. Historical converted leads require the normal conversion workflow. Exported cells that could be interpreted as spreadsheet formulas are prefixed with an apostrophe.

## Duplicate review

Use **Duplicate matches** on a row to review candidates.

| Record type     | Match rule                                                                       |
| --------------- | -------------------------------------------------------------------------------- |
| Lead or contact | Same nonempty email. Lead candidates are unconverted.                            |
| Company         | Same name, case insensitive.                                                     |
| Deal            | Same name, pipeline, and linked company, including deals with no linked company. |

Owners and Admins can select a match and choose the record to keep. The survivor's existing values take precedence and missing optional values can be filled from the match. The merge moves linked notes, tasks, attachments, tags, and inbound CRM links in one revision-checked transaction. Repeated tags are combined. The activity attachment limit still applies to the merged record. Review both records before confirming removal of the duplicate.

## Permissions and local setup

All workspace roles can use the directory for record types they can read and manage personal saved views. Editing values requires the record update grant. Owners, Admins, and Managers can configure fields and use CSV. CSV imports also require the record create grant. Merging requires the record update and delete grants plus the merge grant. Tags and assignment use their separate activity and CRM grants.

Apply migration `202612010005_directory_extensions` with `pnpm db:migrate`. The API prefix is `/api/v1/organizations/{organizationId}/directory`. Local Swagger lists the request and response schemas.
