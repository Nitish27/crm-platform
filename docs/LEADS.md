# Leads and record ownership

Open **Leads** in a workspace. Add a potential customer, then use **Edit lead** to update their information and status. The directory filters by status and owner and searches names, emails, companies, and sources.

## Lead workflow

1. Add a lead with a first name. Last name, email, phone, job title, company name, and source are optional.
2. Set the status as the lead progresses through New, Working, Qualified, or Disqualified.
3. Open a Qualified lead and choose **Convert lead**. Create a contact on its own, link an existing workspace company, or create a company from the lead's company name.
4. Follow the links from the converted lead to the resulting records. The converted lead keeps its status and timestamp if either result is later deleted.

Conversion copies the lead's person fields and owner to the new contact. A new company also inherits the lead's owner. An existing company's ownership stays with its current owner. A conversion creates one contact, and simultaneous requests at the same revision can complete once. Converted lead fields stay fixed. The record timeline can still hold activity. [Activities](ACTIVITIES.md) Lead conversion creates its audit events in the same transaction as the records.

## Ownership and permissions

Leads, contacts, and companies start assigned to the member who creates them. Contacts and companies from before milestone 2.2 start unassigned. **Change owner** on a record lets an authorized user select a current member or clear the assignment. The directories offer **Owned by me** and **Unassigned** filters. Removing a member clears their CRM assignments and invalidates affected edit revisions.

| Action                                 | Owner | Admin | Manager | Member | Viewer |
| -------------------------------------- | ----- | ----- | ------- | ------ | ------ |
| View and search leads                  | Yes   | Yes   | Yes     | Yes    | Yes    |
| Add, edit, and convert qualified leads | Yes   | Yes   | Yes     | Yes    | —      |
| Reassign CRM records                   | Yes   | Yes   | Yes     | —      | —      |
| Delete an unconverted lead             | Yes   | Yes   | —       | —      | —      |

Workspace permissions govern access to records. Assignment tracks responsibility. Conversion requires `leads.convert` and `contacts.create`. Linking a company requires `companies.read`. Creating a company requires `companies.create`. Assignment requires `crm.assign` and the record type's update permission. Owner names require `members.read`, and conversion links require read access to the target resource.

## API

Paths start with `/api/v1/organizations/{organizationId}`. The verified session, exact Origin and session CSRF proof apply to writes.

| Method | Path                                     | Input                                                                                                                                   |
| ------ | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/leads`                                 | Optional `q`, `status`, `owner`, `cursor`, and `limit` (1–50).                                                                          |
| GET    | `/leads/{id}`                            | Returns the record and current revision.                                                                                                |
| POST   | `/leads`                                 | Lead fields and optional initial status.                                                                                                |
| PATCH  | `/leads/{id}`                            | Current `revision` and changed lead fields.                                                                                             |
| DELETE | `/leads/{id}`                            | Current `revision`.                                                                                                                     |
| PATCH  | `/{leads,contacts,companies}/{id}/owner` | Current `revision` and `ownerMembershipId` or `null`.                                                                                   |
| POST   | `/leads/{id}/convert`                    | Current `revision` and a `company` object with `mode` set to `none`, `new`, or `existing`. The existing mode also requires `companyId`. |

List filters accept `owner=mine` or `owner=unassigned`. Lead status accepts `NEW`, `WORKING`, `QUALIFIED`, `DISQUALIFIED`, or `CONVERTED`. Only conversion sets `CONVERTED`. A stale write returns `CRM_RECORD_CONFLICT`. Reopen the dialog to get the latest record before retrying. Foreign records and assignment targets return the same 404 as missing records.
