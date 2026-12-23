# Leads design

Why Leads (`/leads`) looks and behaves the way it does. See [Leads](LEADS.md) for permissions and the API. This is slice 1 of the plan in the Leads product brief; the [design notes](superpowers/specs/2026-12-22-leads-inbox-design.md) record what it builds.

![Leads inbox of the demo workspace](screenshots/leads-inbox.png)

## What Leads is for

Leads is the team's list of people who might buy and have not been worked yet. It answers four questions:

1. Who is waiting for us, and for how long?
2. What did we try, and what happens next?
3. Who has not been picked up?
4. Why did the leads we let go leave, and should one come back?

Before this redesign, a lead was a form with a status. The list showed no wait time, last touch or next step. Status changed only when someone opened Edit lead, "Working" mixed "tried" and "talked", and a disqualified lead had no reason and never came back.

## Statuses

| Status       | Means                                                 | How a lead gets there                                     |
| ------------ | ----------------------------------------------------- | --------------------------------------------------------- |
| New          | Nobody has reached them yet                           | Added by hand, import or the API, or reopened             |
| Attempting   | We tried and did not get through                      | A logged call or meeting that did not connect, or by hand |
| Connected    | We talked                                             | A connected call or a held meeting, or by hand            |
| Qualified    | There is a real need; ready to convert                | By hand                                                   |
| Disqualified | Not now or not ever, with a reason                    | By hand, with a reason from the workspace list            |
| Converted    | Now a contact, and a company when one was linked/made | Conversion only                                           |

- **Calls and meetings move the status, forward only.** A member logging a call or meeting on an open lead moves New to Attempting, or New and Attempting to Connected. Nothing moves a lead back, nothing moves Qualified, and an automation's activity moves nothing. Without permission to edit leads, the call is saved and the status stays.
- **The statuses are the same in every workspace**, as the four task statuses are. Home, workflows, scoring and later reports depend on what each one means.
- **Every move is recorded**, with its cause and who made it. The history starts at this release.
- **First touch** is the first call or meeting a member logged, never earlier than the lead itself. It does not change the lead's revision, so open forms keep working.

## The Leads page

- **Views with counts:** My open leads (the default), Unassigned, All open and Closed. Each view has an address, so it can be reloaded or shared.
- **Chips with counts, one at a time:** Needs first touch, Over target (New and older than the workspace's response target), No next step (past New with no open task) and Follow-up due (a task due today or earlier in the workspace's time zone). The task chips need permission to read activities.
- **Sort:** Needs attention (earlier status first, then longest there), Newest or Oldest.
- **The list** shows the lead with job title and company, status, how long it has waited or its last call or meeting, the next task, score and owner. Lateness is written in words ("Waiting 1 h 24 min", "Over target"), not shown by color alone.
- **The board** has New, Attempting, Connected and Qualified columns with counts. Every card has a **Move** menu; dragging is a shortcut for it. Closed leads stay in the Closed view, which has no board.
- **The preview** opens a lead beside the list or board, as a task opens beside the Tasks board, with Log call, Add task, Mark qualified or Convert, Disqualify or Reopen, and **Open full page**.
- **Up to 50 selected leads** can be assigned, moved or disqualified with one reason. A batch is all or nothing: if any lead changed since it was selected, nothing changes and the message says so.
- **Undo** follows every move and disqualification for 10 seconds. Undoing a reopen is not offered, because disqualifying again needs a reason.
- **The address keeps the view, chip, sort, layout and open lead.** Search text is left out because it may contain customer names. Home's older links with `owner` still open the matching view.

## Adding and editing

- **A drawer from the right**, like the Tasks drawer, for adding and editing. It opens on First name; status sits last and defaults to New. A click beside it does not discard what was typed.
- **Source** comes from the workspace list. A lead whose source is not in the list keeps it.
- **Possible duplicates** are named while typing, with links, when an email, a phone number (seven or more digits) or a first name, last name and company match an open lead or a contact. The lead can still be saved.
- **Save and add another** keeps the source, for a stack of business cards from one event.

## The lead page

![A lead's page in the demo workspace](screenshots/lead-page.png)

- **Header:** name, job title and company, then a line of what is known: owner, when the lead was added, first response time (or how long a New lead has waited), source and score. Unknown parts are left out. Actions: Log call, Mark qualified or Convert lead, Disqualify, then Edit lead, Change owner and Delete lead.
- **Status path:** New, Attempting, Connected, Qualified and Converted as an ordered list with the current step marked for assistive technology. Below it, fixed guidance for the current status, such as "At Connected: find out if there is a real need".
- **Disqualified banner:** the reason (or "No reason recorded" for leads from before this release), the note, the reopen date and **Reopen now**. It takes the path's place, because a disqualified lead has no current step.
- **Status history** lists every move, newest first, with its cause ("after a call or meeting", "scheduled reopen") and who made it.
- The score panel, custom fields and activity stay as they were.

## Disqualifying and reopening

- **A reason is required**; a note and a reopen date (within two years) are optional. Choosing a reason with a suggested delay, such as Bad timing (90 days), fills in the date, and **In 30 days**, **In 90 days** and **Don't reopen** change it in one click.
- **On the reopen date**, in the workspace's time zone, the lead returns to New with the same owner, and the owner gets a task "Reconnect with {name}" due that day. The member who set the date is recorded as the actor, or "Automation" if they have left.
- **On the third scheduled reopen** the lead stays disqualified and the owner gets "Decide whether to keep {name}" instead, so no lead cycles forever. Reopening by hand does not count.
- Notifications for reopening wait for slice 3; the task is how the owner hears about it.

## Lead settings

**Settings → Leads** edits three things. Owners and Admins can change them; everyone who can read leads sees them read-only.

- **Response target:** 15 or 30 minutes, 1, 2 or 4 hours, or 1 or 2 days, counted in calendar time. The default is 1 hour.
- **Sources:** Website, Referral, Event, Outbound, Partner, Paid ads and Other by default, plus every source a workspace had already used. Renaming one renames it on the leads that use it.
- **Disqualify reasons:** Not a fit, No budget, Bad timing (90 days), No response (30 days), Chose a competitor, Duplicate, and Spam or invalid by default.
- Choices can be added, renamed, reordered, archived and restored, never deleted, so old leads keep their values. Names are unique regardless of letter case, and at least one reason stays active.
- The form keeps the revision it was opened with. If someone else saves first, it says so and keeps the draft until **Reload**.

## Phone

Below 900 px of page width, the list keeps the lead, status and wait, and leaves out next step, score and owner. Below 680 px, the views move into a menu, the chips scroll in one line, and the board shows one column at a time with the columns and their counts above it. The page never scrolls sideways at 320 px.

## Accessibility

The target is WCAG 2.2 AA.

- Status, waiting and lateness are written in words. The path marks the current step with `aria-current` and says ", done" for steps behind it.
- Every drag has a **Move** menu that works by keyboard and touch.
- Focus returns to the lead's name when the preview closes, and to the button that opened a drawer or dialog.
- Automated checks cover the inbox, preview, drawer and disqualify dialog in both themes at 320 px. Screen readers have not been tested by hand.

## What other products do

These observations come from search summaries of help pages and forums read on 22 December 2026, collected in the Leads product brief. No product was used directly, and some pages may be out of date. Vendor pages describe their own products. Nothing was copied from their interfaces.

| Product    | Finding                                                                                                                                                                                                         | What Leads does                                                      |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| HubSpot    | Leads move through New, Attempting, Connected, Qualified and Disqualified, [moved by outreach](https://community.hubspot.com/t5/Releases-and-Updates/Live-Lead-Management-in-Prospecting-Workspace/ba-p/867105) | The same statuses, moved by logged calls and meetings                |
| Salesforce | [Path](https://trailhead.salesforce.com/content/learn/modules/leads_opportunities_lightning_experience/visualize-success-with-path-and-kanban) shows guidance for each status                                   | A status path with fixed guidance on the lead page                   |
| Pipedrive  | A [Leads Inbox](https://support.pipedrive.com/en/article/leads-inbox) keeps unqualified leads apart from deals; hot, warm and cold are labels kept by hand                                                      | An inbox with views and counts; no hand-kept labels                  |
| Close      | [Smart Views](https://help.close.com/docs/smart-views) are saved lists to work through; its guidance [keeps call attempts out of statuses](https://help.close.com/docs/common-lead-status-mistakes-to-avoid)    | Views and chips to work through; attempts come from the activity log |
| Zoho CRM   | [Upserts match leads on email](https://www.zoho.com/crm/developer/docs/api/v8/upsert-records.html)                                                                                                              | Warns about duplicates by email, phone, or name with company         |
| Linear     | [Triage](https://linear.app/docs/triage) gives new work its own queue                                                                                                                                           | Unassigned is a view of its own                                      |

## Not built

| Idea                                     | What it needs first                                                          |
| ---------------------------------------- | ---------------------------------------------------------------------------- |
| Converting into a deal, matching the CRM | Slice 2: a review screen that links or creates the contact, company and deal |
| Routing rules, away and capacity         | Slice 3, with notifications beyond teams and response metrics                |
| Keyboard shortcuts in the inbox          | The app-wide shortcut system that Activity listed as not built               |
| Funnel reports and an engagement score   | Slice 4, reading the status history this slice starts                        |
| Web forms and email-in                   | Slice 5: public capture with spam protection                                 |
| Custom statuses for a workspace          | A rule for what each one means to Home, workflows, scoring and reports       |
| Lawful basis and Do not contact          | A decision on where consent lives and what it hides                          |
| Partial success for batches              | A bulk write with one answer for each lead                                   |
