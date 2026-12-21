# Activity log design

Approved on 2026-12-16 from a clickable mockup (v2.1). This file records the decision. The product description will live in `docs/ACTIVITY_DESIGN.md`.

## Why

Activity was a flat list of cards. It could not say who did something or when it happened, it had no way to record a call or a meeting, and every card carried up to four buttons. Home answers "how are we doing?" and Tasks answers "what do I do next?". Activity should answer "what has been happening with our customers, and who is working on them?"

## Approaches

1. **A team log. Chosen.** Adds an author, calls and meetings with an outcome, and the time something happened. Needs a migration.
2. A planner like Pipedrive's. Overlaps Tasks and Calendar.
3. A visual rebuild only. No migration, but entries could not name a person, and only notes could be logged.

## Decisions

- **Two new types, Call and Meeting.** A call has an outcome (Connected, Left voicemail, No answer, Busy, Wrong number), a direction (Outbound or Inbound) and an optional length in minutes. A meeting has an outcome (Held, No-show, Rescheduled, Cancelled) and an optional length. Both have a summary, optional notes and the time they happened, which cannot be in the future.
- **Every activity has an author.** New activities store the member who added them and a copy of that member's name. Removing a member clears the link but keeps the name. Activities that workflows create say "Automation". Existing activities take their author from the audit history; any with no audit entry show no author.
- **Ordered by when it happened.** Notes, tasks, tags and files happen when they are added. An entry logged more than a minute after it happened also shows when it was logged.
- **Logging a call or meeting can add a follow-up task** in the same step. The author is assigned the follow-up.
- **One pinned note per record.** Pinning a note unpins the record's previous one.
- **The Activity page** opens on Everyone, in Compact view. It has the following:
  - Type chips with counts: All, Calls, Meetings, Notes, Tasks, Files and Tags.
  - Filters for person (Everyone, Only mine, one person, Automations), record type, period (Any time, Today, Last 7 days, Last 30 days) and outcome.
  - A Compact/Detailed switch, with entries grouped by day.
  - A details panel on the right.
  - A **Log activity** drawer for a call, meeting, note or file.

  The address keeps everything except the search text. Counts stop at 1,000 and then read "1,000+".

- **Record pages** open in Detailed view. Below the record's fields they show, in order:
  - A composer.
  - "Up next": the record's open tasks.
  - The pinned note.
  - Type chips and the history.

  A company's history includes its contacts' and deals' activity, and a contact's includes its deals', with a switch to show only the record itself. Entries from a related record say which record they came from.

- **Tasks appear as events** (created, completed) and open in Tasks. They are never managed twice.
- **Days and periods use the person's time zone**, the one their dates are already shown in.
- **Phone:** below 680 px, filters move behind a Filters button. The page never scrolls sideways.

## Not included

Mailbox sync, deal stage and owner changes in the feed, @mentions, custom activity types, a link from a call to a specific contact, and a text index for search.

## A failure would be

- A feed entry the member may not read, including one that reaches them through a related record.
- An author or name shown to another workspace.
- A call logged in the future.
- A follow-up task saved without its call, or a call without its follow-up.
- Two pinned notes on one record after a pin.
- Days that disagree with the times shown beside them.
