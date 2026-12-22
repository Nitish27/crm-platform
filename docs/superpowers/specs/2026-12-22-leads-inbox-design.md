# Leads inbox design (slice 1)

Approved on 2026-12-22, when the owner accepted every recommendation in the Leads product brief and asked to start slice 1. The brief is the artifact "Leads product brief". This file records what slice 1 builds. The product description will live in `docs/LEADS_DESIGN.md`, and the API in `docs/LEADS.md`.

## Why

Leads stores a lead but cannot run a lead process. The list does not show who is waiting, what was tried or what happens next. Status changes only when someone opens Edit lead, and "Working" mixes "tried" and "talked". A disqualified lead has no reason and never comes back. Slice 1 makes Leads the team's work list for new demand. Later slices add conversion into a deal (2), routing and response metrics (3), reports and engagement scoring (4) and outside capture (5).

## Approaches

1. **Fixed statuses that move from the activity log, with a stored status history. Chosen.** Attempting and Connected follow logged calls and meetings, so nobody keeps them current. A history table records every move for the record page now and for funnel reports in slice 4.
2. Custom statuses per workspace. Rejected: automatic moves and reports depend on what each status means, the same reason Tasks keeps four fixed statuses.
3. Hot, warm and cold labels on today's statuses. Rejected: labels kept by hand go stale.

For the list order:

1. **Sort by stage, then by time in that stage. Chosen.** Stored columns and one index keep it fast and pageable with the existing cursor.
2. A computed "needs attention" rank (over target, then due today, then the rest). Rejected for now: it needs raw SQL paging over values that change with the clock. The Over target and Follow-up due chips give the same reach in one click.

For the source list:

1. **A workspace list that guides entry and keeps the lead's source as text. Chosen.** Home, reports, CSV, search and scoring keep reading `Lead.source` unchanged. Renaming a list entry renames it on the leads that use it, in the same transaction.
2. A foreign key from each lead to the list. Rejected for slice 1: every reader of `source` would change, for the same result in the interface.

## Decisions

### Statuses

- **New, Attempting, Connected, Qualified, Disqualified, Converted.** The first four are open. Working is removed.
- **Existing Working leads** become Connected if they have a connected call or a held meeting, otherwise Attempting. Saved workflows whose trigger names Working are rewritten to Attempting in the same migration.
- **Automatic moves go forward only.** A call or meeting logged by a member (not automation) on an open lead:
  - A connected call (either direction) or a held meeting moves New or Attempting to **Connected**.
  - Any other call outcome except Wrong number, or any other meeting outcome, moves New to **Attempting**.
  - Nothing moves Qualified, Disqualified or Converted, and nothing moves a lead back. Editing a call's outcome later applies the same rule. Deleting it moves nothing.
  - The move needs the actor's `leads.update` grant; without it the call is saved and the status stays.
  - A move bumps the lead's revision, triggers "Lead status changed" workflows and writes an audit entry, like a manual move.
- **First touch:** the time of the earliest call or meeting logged by a member, never before the lead was created. Recomputed when such an activity is added, edited or deleted. Stored on the lead for the header now and the response metrics in slice 3. It does not change the lead's revision.
- **People can move a lead to any open status**, from any status except Converted. Only conversion sets Converted. Creating a lead (form, API, CSV) accepts open statuses only.
- **Disqualifying requires a reason** from the workspace list. A note (up to 1,000 characters) and a reopen date (today or later, within two years) are optional. Leads disqualified before this release keep no reason.
- **Moving a disqualified lead to an open status** clears its reason, note and reopen date. The history keeps them.
- **Every move is recorded** in a status history with the previous and new status, the cause (member, activity, reopen, conversion, creation), the member and their name, the reason, and the activity that caused it. A lead's history starts at this release, with no backfill.

### Reopening

- A background job checks once a minute for disqualified leads whose reopen date has arrived in the workspace's time zone.
- The lead returns to **New** with the same owner. Its reason, note and reopen date are cleared, its reopen count rises by one, and a task "Reconnect with {name}", due that day, is added for the owner. The member who set the date is recorded as the actor; if they have left, the audit entry is skipped and the history says "Automation".
- **On the third scheduled reopen** the lead stays disqualified, its date is cleared, and the owner gets a task "Decide whether to keep {name}" instead.
- A suspended workspace is skipped until it reopens. A lead that changed in the meantime (converted, reopened by hand, date moved) is left alone.
- Reopening by hand does not count toward the limit.
- Owner notifications wait for slice 3, which generalizes notifications beyond teams. The task is how the owner hears about it.

### Workspace lead settings

- A new grant, `leads.configure`, for Owners and Admins, edits three things in **Settings → Leads**:
  - **Response target:** 15 or 30 minutes; 1, 2 or 4 hours; 1 or 2 days. Default 1 hour, counted in calendar time.
  - **Sources:** add, rename, reorder, archive and restore. Defaults: Website, Referral, Event, Outbound, Partner, Paid ads, Other. The migration also adds each workspace's sources already in use, merged without regard to letter case.
  - **Disqualify reasons:** add, rename, reorder, archive and restore, each with an optional suggested reopen delay. Defaults: Not a fit, No budget, Bad timing (90 days), No response (30 days), Chose a competitor, Duplicate, Spam or invalid.
- Names are unique per workspace regardless of letter case. Archiving hides a choice from forms and keeps it on records. At least one active reason must remain.
- A source typed through the API or CSV that matches a list entry is saved with the list's spelling. Other values are kept as typed, so imports never fail on a new source.

### The Leads page

- **Views as tabs with counts:** My open leads (the default), Unassigned, All open and Closed.
- **Chips with counts, one at a time:** Needs first touch (New), Over target (New and older than the response target), No next step (open, past New, with no open task) and Follow-up due (an open task due today or earlier in the workspace's time zone).
- **Sort:** Needs attention (the default: earlier stage first, then longest in that stage), Newest or Oldest.
- **List columns:** lead (name, then job title and company), status, waiting or last touch, next step, score and owner. A New lead shows how long it has waited, and "over target" in words once past the target. Other leads show their latest call or meeting. Next step is the open task due soonest; a lead past New without one shows "No next step".
- **Board:** New, Attempting, Connected and Qualified columns with counts. Every card has a **Move** menu; dragging is a shortcut for it. Closed leads stay in the Closed view.
- **Preview panel:** a row or card opens the lead on the right, as a task opens on the Tasks board. It holds the status path, Log call, Add task, Disqualify or Mark qualified, contact details, the next task and the last touch, and **Open full page**.
- **Bulk:** select up to 50 leads to assign (the existing directory batch), change status or disqualify with one reason. A batch is all or nothing, like the existing bulk actions: if any lead changed since it was selected, nothing changes and the message says so.
- **Undo** follows every status move and disqualification, for 10 seconds.
- The address keeps the view, chip, sort, layout and open lead. Search text is left out. Home's links with `owner` and `status` still work and show as a removable status filter.
- **Phone:** below 680 px, views go in a menu, chips scroll in one line, the list folds to name, status and wait, and the board shows one column at a time, like Tasks.

### Adding and editing

- A **drawer from the right** with a fixed header and footer replaces the dialog, for adding and editing. It opens on First name. Status sits last and defaults to New.
- **Source** is chosen from the workspace list. A lead's current source that is not in the list stays selectable on that lead.
- **Duplicate warning:** when email, phone (seven or more digits) or first name, last name and company together match an open lead or a contact, a notice names up to three matches with links, and the lead can still be saved.
- **Save and add another** keeps the source for the next lead.

### The lead page

- **Header:** name, job title and company, status, owner, when it was added, first response time, source and score, with actions: Log call, Edit, Disqualify or Reopen, Mark qualified or Convert.
- **Status path:** New, Attempting, Connected, Qualified and Converted as an ordered list with the current step marked. Below it, fixed guidance for the current status.
- **Disqualified banner:** reason, note, reopen date and **Reopen now**. Converted keeps today's links.
- **Status history** lists every move with its cause and who made it.
- Today's score panel, custom fields and activity stay as they are.

### Interfaces

- `GET /leads` adds `view`, `queue` and `sort`, and returns each lead's status time, first touch, last touch, next task, disqualification and reopen count, plus the workspace day and response target. Paging uses the existing cursor.
- `GET /leads/counts` returns view, chip and status counts for the current search. Counts stop at 1,000.
- `GET /leads/matches` returns up to three matching leads and contacts for the duplicate warning.
- `PATCH /leads/{id}` accepts a `disqualification` with the reason, note and reopen date when `status` is Disqualified.
- `POST /leads/status` moves up to 50 leads at once, with the same rules.
- `GET /leads/{id}/history` lists the lead's status history.
- `GET` and `PUT /lead-settings` read and replace the response target, sources and reasons, using a settings revision.

## Not included

Conversion into a deal and CRM matching on conversion (slice 2). Routing, away and capacity, notifications and response metrics (slice 3). Keyboard shortcuts, reports and engagement scoring (slice 4). Web forms and email-in (slice 5). Lawful basis and Do not contact. Partial success for batches. Status moves shown inside the activity feed.

## A failure would be

- A lead disqualified through any path without a reason.
- An automatic move that goes backward, skips a manual decision, or fires on an automation's activity.
- A history entry, count, match or setting visible to another workspace or to a member without the grant.
- A reopen that runs twice, runs in a suspended workspace, or overrides a change made in the meantime.
- A Working lead or workflow trigger left unreadable after the migration.
- Two sources or reasons whose names differ only in letter case.
- A page of leads that repeats or skips a lead when paging in one sort.
