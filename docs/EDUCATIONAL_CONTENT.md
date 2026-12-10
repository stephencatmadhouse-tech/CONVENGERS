# Educational Content Episodes — Time-Sensitive

**Core principle: construction progress must trigger production awareness.** For each educational episode, the team always sees:
* **what** needs to be filmed;
* **when**: the construction window;
* **who** is involved;
* **why** it is time-sensitive.

* **Internal app:** *Production → Educational Content*, with six tabs:
  * Episode Overview;
  * Episode Management;
  * Time-Sensitive Episodes;
  * Production Readiness;
  * Shoot Timeline (timeline, upcoming and construction-dependent shoots; episode events themselves are kept in the Production & Content Calendar);
  * Pending Topics & Clarifications.
* **Client portal:** *Production & Content → Educational episodes & learning library* (`#/portal/production/library`; the old `#/portal/edu` address still works), read only, for everyone on the client portal, signed in or not.

## Data: added to the existing records, nothing duplicated

| Information | Where it lives |
|---|---|
| Episodes 1–24: number, film title, shoot dates, director, characters, status | the existing `episodes` records (unchanged; the film title is kept) |
| Educational topics, points, clarifications and reference links from the **November 27, 2026 meeting notes** | `src/domain/eduSeed.ts`. These are **defaults**, keyed by episode number and kept exactly as recorded. Nothing was invented. |
| Edits: title, topic, description, objective, topic status, technical resource person, site condition, target completion, references, notes, attachments, clarification answers, checklist | `episodeProduction/{episodeId}.edu`, the existing production record for each episode. Stored values replace the defaults. |
| Script and episode approvals | `episodeProduction/{episodeId}.eduApproval`, writable by directors and managers only (Firestore rules) |
| Construction milestones | the existing construction register (scopes, pours, milestones). Links are saved as the episode's **depends on** list, the same field the Gantt chart and Production Alignment use. |
| Time-sensitive classification | the episode's production classification, shared with Production Alignment and the Production & Content Calendar |
| History | every change is logged on the episode's production record (action, before → after, who, when) |

### Format

| Episodes | Format |
|---|---|
| 2–23 | 3 minutes: educational segment 1:30 and film / entertainment segment 1:30 |
| 1 and 24 | Standalone, independent format |

## Time-sensitive classification

The meeting notes give **suggested** classifications:
* **Time-sensitive:** Episodes 3, 5, 6, 7, 13, 19, 20, 21 and 22 (survey and soil testing, excavation and footing, rebar, toolbox meeting, electrical, inspection, plumbing, house tour, roof leak test).
* **Non-time-sensitive:** all the others.

Production administrators confirm or change each classification on the *Time-Sensitive Episodes* tab.

**Suggested construction links** are shown as *suggested* until someone confirms them with *Confirm construction links*:

| Episode | Linked construction activity |
|---|---|
| 3 | Site mobilization / layout; Site clearing & preparation |
| 5 | Excavation / foundation works; Footing reinforcement & formworks |
| 6 | Slab reinforcement & embedded MEP; 3F steel deck / reinforcement |
| 13 | 2F electrical works; GF electrical rough-ins |
| 20 | 2F plumbing works; GF plumbing rough-ins |
| 22 | 3F roof I-beams / framing; roof trusses |

Episodes 7, 19 and 21 are time-sensitive but have **no specific milestone**: a toolbox meeting, a material inspection, and a house tour. No construction dependency is assumed for them.

### Dependency status

The status is evaluated automatically every time the construction schedule changes:

| Status | Meaning |
|---|---|
| Upcoming Construction Activity | starts in more than 21 days |
| Shooting Coordination Required | starts within 21 days, and the shoot is not yet confirmed and ready |
| Ready for Educational Shoot | starts within 21 days, and the shoot is confirmed and every requirement is met |
| Construction Activity in Progress | the work has started: film now |
| Last Opportunity to Shoot | the work ends within 3 days |
| Construction Activity Completed | the work has finished and the educational footage is recorded |
| Missed Shooting Window | the work has finished without filming; flagged for production review |
| Milestone Not Linked | time-sensitive, with no construction activity linked yet |

**A construction date is never turned into a shooting date.** The production team proposes a date, and the director confirms it. The confirmed date then becomes the episode's date in every module.

## Production readiness

There are 17 checklist items, in three groups:
* **Content:** topic confirmed, objective established, technical information verified, script prepared, script approved.
* **Production:** characters confirmed, director confirmed, shooting date proposed, shooting date confirmed, location or site condition ready, equipment prepared.
* **Post-production:** educational footage, film segment, editing, final review, episode approved, published / archived.

Several items update themselves from the records:
* topic confirmed;
* objective;
* script approval;
* characters confirmed;
* director confirmed;
* shooting date proposed and confirmed;
* site condition ready, when the construction work is under way;
* episode approval.

*Technical information verified* cannot be ticked while a clarification is still open. **An episode is production-ready only when every Content and Production item is done.**

## Status colours

| Colour | Meaning |
|---|---|
| Green | Ready or completed |
| Yellow | Pending confirmation |
| Orange | Requires coordination: open clarifications, coordination needed, work in progress, construction moved or delayed |
| Red | Urgent: last opportunity, missed window, or overdue target |
| Gray | Not yet started: topic not yet confirmed |

## Alerts (six triggers)

1. **Upcoming construction milestone:** the linked activity starts within 14 days.
2. **Shooting coordination required:** a date is not yet confirmed, or no date has been proposed inside an approaching window.
3. **Construction schedule change:** the linked activity was moved or is delayed.
4. **Last opportunity to shoot:** CRITICAL.
5. **Missed shooting window:** sent for production review.
6. **Pending technical clarification:** sent to the assigned technical resource person.

Each alert gives the episode, the construction milestone, the reason, the required action, the responsible person, the target coordination date and the priority.

Alerts appear on the Overview and in the internal **notification center**. Directors, managers and the production team see all of them; the technical resource person (matched by name) sees the alerts that name them. Stakeholders see production advisories in the portal.

## Reports

* **Report (PDF):** a branded printable *Educational Content Production Report* with the CONVENGERS logo. It covers:
  * progress and completed episodes;
  * upcoming shoots;
  * time-sensitive and construction-dependent requirements;
  * pending clarifications;
  * character availability;
  * delayed or missed opportunities;
  * accomplishments.
* **Excel:** a workbook with sheets for Summary, Episodes, Time-Sensitive, Upcoming Shoots, Clarifications, Characters and Alerts. It opens directly in Excel and needs no extra library.

## Client learning library

Each episode's editor has a **Client library** section:

* library category: Building Construction Fundamentals, Materials and Specifications, Construction Quality, Interior Fit-Out, Building Maintenance, Homeowner Tips, Construction Best Practices;
* short description for clients, thumbnail link, video link, publication date;
* content status: follows production automatically (*Upcoming* until filming starts, then *In Progress*), or set by hand;
* **client visibility** (directors, managers and administrators only; the rules enforce it):

| Visibility | Portal |
|---|---|
| Internal Only (default) | Not listed in the library |
| Stakeholder Approved | Listed with its description; no video link |
| Published | Listed as *Published* with its video link and publication date |

Before an entry can leave *Internal Only* it needs a category and a description or objective; *Published* also needs the video link and the publication date. Nothing is filled in automatically.

## Roles

| Role | Can |
|---|---|
| Director / project manager / administrator | Everything: confirm topics, classifications and construction links, approve scripts and episodes, confirm shooting dates |
| Production team (staff) | Edit episode details, answer and add clarifications, tick checklist items, propose shooting dates, upload references and attachments |
| Technical resource person | Named per episode; answers clarifications and receives the technical alerts |
| Characters / talent | See their episodes and projected schedules in the portal; confirm availability in the Production & Content Calendar |
| Stakeholders / client | Read only: progress, timeline, upcoming filming, time-sensitive content, approvals. Internal notes and attachments are never published. |

## Before using it

1. Publish the updated `firestore.rules`. They make `eduApproval` and `eduVisibility` manager-only.
2. Nothing else to do: the client copy publishes and updates itself whenever a director, manager or administrator has the app open.

## Tests

| Suite | Result |
|---|---|
| Unit: 24 episodes on the existing records, notes kept as written, formats, suggestions, dependency statuses (missed, in progress, last opportunity, completed), readiness and mandatory items, stored edits, KPIs, alert triggers, Excel | 4 new (91 in total) |
| Security rules: staff edit and answer, approvals manager-only, clients cannot read | 7 new (183 in total) |
| Browser: Educational Content | 12 / 12 |
