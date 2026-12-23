# Leads and record ownership

Open **Leads** in a workspace to work through new demand: **My open leads**, **Unassigned**, **All open** and **Closed**, with chips for leads that need a first touch, are over the response target, have no next step or have a follow-up due. [Leads design](LEADS_DESIGN.md) explains the page, the lead page and the reasons behind them.

## Lead workflow

1. Add a lead with a first name in the **Add lead** drawer. Last name, email, phone, job title, company name and source are optional. The drawer names possible duplicates while you type.
2. Log calls and meetings. A call that does not connect moves a New lead to Attempting; a connected call or a held meeting moves New or Attempting to Connected. Any open status can also be chosen by hand.
3. Mark the lead **Qualified**, or **Disqualify** it with a reason, an optional note and an optional reopen date. On that date it returns to New with its owner and a task to reconnect.
4. Open a Qualified lead and choose **Convert lead**. Create a contact on its own, link an existing workspace company, or create a company from the lead's company name.
5. Follow the links from the converted lead to the resulting records. The converted lead keeps its status and timestamp if either result is later deleted.

Conversion copies the lead's person fields and owner to the new contact. A new company also inherits the lead's owner. An existing company's ownership stays with its current owner. A conversion creates one contact, and simultaneous requests at the same revision can complete once. Converted lead fields stay fixed. The record timeline can still hold activity. [Activities](ACTIVITIES.md) Lead conversion creates its audit events in the same transaction as the records.

Every status change is kept in the lead's status history and audited as `lead.status_changed`, inside the same transaction. Notes, names and sources are never put in audit metadata.

## Lead settings

**Settings → Leads** holds the workspace's response target (15 or 30 minutes, 1, 2 or 4 hours, or 1 or 2 days; 1 hour by default), its sources and its disqualify reasons. Choices are archived, not deleted, and names are unique regardless of letter case. A source sent through the API or CSV that matches a list entry is saved with the list's spelling; other values are kept as typed. Saving writes `lead_settings.updated` to the workspace audit history.

## Ownership and permissions

Leads, contacts, and companies start assigned to the member who creates them. Contacts and companies from before milestone 2.2 start unassigned. **Change owner** on a record lets an authorized user select a current member or clear the assignment. The Leads page offers **My open leads** and **Unassigned** views; the other directories offer **Owned by me** and **Unassigned** filters. Removing a member clears their CRM assignments and invalidates affected edit revisions.

| Action                                 | Owner | Admin | Manager | Member | Viewer |
| -------------------------------------- | ----- | ----- | ------- | ------ | ------ |
| View and search leads                  | Yes   | Yes   | Yes     | Yes    | Yes    |
| Add, edit, and convert qualified leads | Yes   | Yes   | Yes     | Yes    | —      |
| Reassign CRM records                   | Yes   | Yes   | Yes     | —      | —      |
| Delete an unconverted lead             | Yes   | Yes   | —       | —      | —      |
| Manage lead settings                   | Yes   | Yes   | —       | —      | —      |

Workspace permissions govern access to records. Assignment tracks responsibility. Conversion requires `leads.convert` and `contacts.create`. Linking a company requires `companies.read`. Creating a company requires `companies.create`. Assignment requires `crm.assign` and the record type's update permission. Lead settings require `leads.configure` to change and `leads.read` to view. Owner and actor names require `members.read`, and conversion links require read access to the target resource. A logged call or meeting moves a lead only when its author holds `leads.update`. Last touch, next task and the task chips need `activities.read`.

## API

Paths start with `/api/v1/organizations/{organizationId}`. The verified session, exact Origin and session CSRF proof apply to writes.

| Method | Path                                     | Input                                                                                                                                                                                                  |
| ------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/leads`                                 | Optional `q`, `view` (`all`, `mine`, `unassigned`, `open`, `closed`; default `all`), `queue`, `sort` (`attention`, `newest`, `oldest`; default `oldest`), `status`, `owner`, `cursor`, `limit` (1–50). |
| GET    | `/leads/counts`                          | Optional `q`, `view`, `owner` and `status`. Returns view, chip and open-status counts; 1,001 means "1,000+".                                                                                           |
| GET    | `/leads/matches`                         | Optional `email`, `phone`, `firstName`, `lastName`, `companyName` and `excludeLeadId`. Returns up to 3 leads and 3 contacts.                                                                           |
| GET    | `/leads/{id}`                            | Returns the record and current revision.                                                                                                                                                               |
| GET    | `/leads/{id}/history`                    | Returns up to 100 status changes, newest first.                                                                                                                                                        |
| POST   | `/leads`                                 | Lead fields and an optional open status (default `NEW`).                                                                                                                                               |
| PATCH  | `/leads/{id}`                            | Current `revision` and changed lead fields. With `status` set to `DISQUALIFIED`, a `disqualification` with `reasonId`, optional `note` (up to 1,000 characters) and optional `reopenOn`.               |
| POST   | `/leads/status`                          | `leads` (1–50 `{ id, revision }`), `status` and, for `DISQUALIFIED`, a `disqualification`. All or nothing.                                                                                             |
| DELETE | `/leads/{id}`                            | Current `revision`.                                                                                                                                                                                    |
| PATCH  | `/{leads,contacts,companies}/{id}/owner` | Current `revision` and `ownerMembershipId` or `null`.                                                                                                                                                  |
| POST   | `/leads/{id}/convert`                    | Current `revision` and a `company` object with `mode` set to `none`, `new`, or `existing`. The existing mode also requires `companyId`.                                                                |
| GET    | `/lead-settings`                         | Returns the settings `revision`, `responseTargetMinutes`, `sources` and `reasons`.                                                                                                                     |
| PUT    | `/lead-settings`                         | The loaded `revision`, `responseTargetMinutes`, and the full `sources` (up to 50) and `reasons` (up to 30, one active) lists. Entries without an `id` are added.                                       |

`queue` accepts `first_touch`, `over_target`, `no_next_step` or `follow_up_due`; `owner` accepts `mine` or `unassigned`. Lead status accepts `NEW`, `ATTEMPTING`, `CONNECTED`, `QUALIFIED`, `DISQUALIFIED` or `CONVERTED`. Only conversion sets `CONVERTED`. `reopenOn` is a `YYYY-MM-DD` date from the workspace's today to two years ahead. A stale write returns `CRM_RECORD_CONFLICT`, and a stale settings save returns `LEAD_SETTINGS_CONFLICT`. Reload before retrying. Foreign records and assignment targets return the same 404 as missing records.
