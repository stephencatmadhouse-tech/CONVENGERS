# Client & Executive Reporting Portal (Bahay Build 2.0)

The portal reads **only the `portal` collection**: sanitized copies that a manager publishes, or that the app keeps in step automatically. It never reads the Master Tracker, BOQ, contractor evaluations, budgets or internal notes directly. Every figure shown comes from a published record; nothing is estimated or filled in.

## Visibility: one record, three states

Internal records are not duplicated. Each publishable item carries a client visibility:

| Visibility | Publications (updates, photos, documents, events) | Educational library |
|---|---|---|
| **Internal Only** | Draft, In review or Archived | Default; not listed |
| **Stakeholder Approved** | Approved, waiting for *Publish* | Listed without the video |
| **Published** | On the portal | Listed with the video |

The *Publishing* module shows a *Client visibility* column. Editing an internal record never changes what is on the portal; only *Publish* (or the automatic production copy, which is redacted first) does.

**Weekly and monthly reports** are published from **Reports** (a manager, after approval). The portal gets a client-safe copy of the text and the figures frozen at approval, one record per period (`W-<monday>` / `M-<yyyy-mm>`). A report prepared in the earlier Weekly & Monthly Reports format and published before is replaced, not duplicated, when the same period is published from Reports. *Publishing → Reports* lists every weekly and monthly report with its portal status.

## Sections

| Section | What clients see |
|---|---|
| **Overview** | Status, overall progress, current phase, milestones (completed / next three), latest announcements, recent progress photos |
| **Construction Progress** | Phases, progress by category, activities grouped by status, latest construction updates. Statuses: *Not Started*, *Ongoing*, *Completed*, *On Hold* (and *Behind Schedule* when the schedule really is behind) |
| **3D Journey** | Construction stages, visualizations, site photos, milestones |
| **Timeline** | Chronological view with upcoming project events, and a month-by-month view |
| **Production & Content Calendar** | Month / Week / Agenda; statuses *Scheduled*, *In Production*, *For Review*, *Completed*, *Published*. No coordinators, notes, talent availability, team assignments or construction activities |
| **Educational Content** | Learning library (approved entries only; search, category and status filters) and episode production progress |
| **Gallery** | Filters by phase, month, category and activity; before & after per stage (earliest vs latest photo); enlarged view with previous / next and keyboard arrows |
| **Updates** | One feed, newest first: announcements, construction updates, schedule changes, reminders, educational content, production updates; optional image and attachment |
| **Documents** | Download links. Project Owner and Executives see every published document; other signed-in stakeholders see only documents marked *Who can download: all stakeholders*. Signed-out visitors see none |

## Roles and enforcement

Access is enforced by `firestore.rules`, not only by hidden buttons.

| Role | Access |
|---|---|
| Admin, director, manager | Everything; publish; set library visibility |
| Project management (construction manager, engineer, quality, staff) | Manage progress and records; cannot change library visibility or approvals |
| Content / production team | Edit episodes, library fields and calendar; cannot change library visibility |
| Owner, executive | Portal, all published documents |
| Client, stakeholder | Portal, read-only; documents shared with stakeholders |
| Talent | Portal plus their own schedule and availability |
| Public (signed out) | Published portal sections except documents |

## Before using it

1. Publish the updated `firestore.rules` (Firebase console → Firestore → Rules). They add the manager-only `eduVisibility` field and the stakeholder document rule.
2. In *Publishing → Documents*, choose *Who can download* for each document you want stakeholders other than the owner to see.
3. In *Educational Content*, fill in each episode's *Client library* section, then a director or manager sets its client visibility.

## Tests

| Suite | Result |
|---|---|
| Unit (redaction, stakeholder statuses, library status) | 94 / 94 |
| Security rules (library visibility, stakeholder documents, portal reads) | 200 / 200 |
| Browser, every role and phone width (`portal2`) | 18 / 18 |
