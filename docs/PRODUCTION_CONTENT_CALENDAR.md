# CONVENGERS Production & Content Calendar

*Plan ahead. Coordinate production. Create meaningful stories.*

This calendar replaces the earlier Production Calendar. It is **for production planning, not construction monitoring.** Directors, the production team, actors and actresses use it to anticipate shoots months ahead, confirm availability and coordinate.

* **Client portal → Production & Content (calendar section).** Signed-in stakeholders, owners, executives and talent see the full calendar. The public sees published events only, with no people.
* **Internal app → Production → Production & Content Calendar**, with five tabs:
  * **Calendar**: the same view, on live data, with actions;
  * **Manage Events**: create, edit and publish events;
  * **Talent & Availability**: consolidated availability, conflicts, actor accounts, reminders;
  * **Proposals**;
  * **Change Log**.

## What the calendar shows (and what it never shows)

Only six categories appear, each with its own colour:

| Category | Types |
|---|---|
| Content Shoot | Educational content filming, Episode production, Character scenes, Behind-the-scenes filming, Special content production |
| Talent Availability | Actor availability, Actress availability, Director availability, Guest appearances, Talent scheduling |
| Production Meeting | Production alignment, Creative direction, Script review, Episode planning, Production coordination |
| Rehearsals & Preparation | Script reading, Blocking, Character preparation, Costume fitting, Technical rehearsals |
| Content Deadlines | Script submission, Storyboard completion, Episode editing, Video review, Final content approval |
| Announcements | Production schedule changes, Shoot cancellations, Rescheduling notices, Important production reminders |

**Construction activities never appear.** That includes electrical, plumbing, structural, masonry, concrete pouring, ceilings and wall assembly.
* Older calendar entries in the *Construction* and *Project Milestones* categories, and inspections, deliveries, site visits and turnover entries, are **kept**.
* They still appear in the internal Project Calendar, but not here.
* No construction data or milestone is deleted.

## Where the items come from (no duplicates, no sample data)

| Calendar item | Source |
|---|---|
| Episode shoots (Content Shoot) | existing **episodes**: target dates set by the production team, confirmed dates, filmed dates (see Production Alignment) |
| Episode release targets (Content Deadline) | the episode's existing **release date** |
| Meetings, rehearsals, deadlines, announcements, extra shoots, talent blocks | existing calendar collection **events** (new optional fields: episode, topic, characters, director, coordinator, call time, duration, production notes, coordination requirements) |
| Characters and actors / actresses | existing **characters** (new optional fields: actor / actress, sign-in email) |
| Availability answers and blocked dates | new **availability** collection (one answer per character per schedule) |
| Construction-related production alerts | the construction register, **as a background reference only** |

## Construction-related production alerts

**Construction milestones are reference dates, not shoot dates.**

* **How alerts are created.**
  * A time-sensitive episode is one linked to construction activities. For each, the system recommends a **filming window** that matches the construction activity.
  * The production team must still confirm and schedule the actual shoot.
  * An episode with no date of its own never appears on the calendar from a construction projection.
* **What each alert shows:**
  * the educational topic and episode;
  * the construction reference and its dates (projected or confirmed);
  * the recommended window, and the current production schedule;
  * the characters and actors needed;
  * the director and coordinator;
  * the coordination requirements;
  * urgency and status.
* **Statuses:**
  * **NEW OPPORTUNITY**: not yet scheduled.
  * **AWAITING CONFIRMATION**: date or talent not confirmed.
  * **FOR COORDINATION**: the construction date changed, or production is confirmed but not ready.
  * **READY FOR PRODUCTION**: confirmed and every pre-shoot item done.
  * **COMPLETED**: filmed.
  * **MISSED OPPORTUNITY**: the construction work is over and the episode was not filmed within it.
* **Urgency:**
  * **CRITICAL**: the construction activity is delayed or moved, or the window starts within 7 days and production is not ready.
  * **HIGH**: within 21 days.
  * **NORMAL**: anything else.

## Talent scheduling and availability

* **Who takes part.** Every production event can list several characters. Their actors and actresses come from the character records, and each card shows how many characters take part.
* **Availability statuses:**
  * **PENDING CONFIRMATION**
  * **AVAILABLE**
  * **UNAVAILABLE**
  * **CONFIRMED FOR SHOOT**: available, and the schedule is confirmed.
* **Nobody is confirmed automatically.** Adding a character is an invitation; the actor or the production team records the answer.
* **What actors and actresses can do.** In the portal they see **My production schedule**, and can:
  * answer **Available**, **Unavailable** or **Request adjustment** (preferred date and reason);
  * **mark dates they are unavailable**;
  * read their reminders and announcements.
  * On phones the page opens on the agenda, with large buttons.
* **What the production team can do.** Record answers on an actor's behalf in the event details. The latest answer counts, whether it came from the actor or from the team.
* **Conflicts.** The same character booked on overlapping shoots, rehearsals or meetings at different places is flagged. Conflicts where both bookings are confirmed are listed first:
  * in the week view, as *Overlapping schedule*;
  * on the *Talent & Availability* tab;
  * in notifications.

### Setting up an actor / actress

1. An administrator gives their account the **Actor / Actress** role in User Management.
2. In **Talent & Availability → Characters, actors and actress accounts**, enter the actor's name and **the same sign-in email** for their character.

They then see their schedule and can answer. The security rules only let them read the characters linked to their email and write answers for those characters.

The same email receives the automatic **shoot reminder emails** 30, 14, 7 and 3 days before each confirmed shoot (see `docs/CAST_REMINDERS.md`). An email is enough for reminders; the account and role are only needed to answer in the portal.

## Calendar views and tools

* **Overview cards** (click to filter):
  * Upcoming Shoots;
  * Upcoming Episodes;
  * Pending Coordination (stakeholders see **Expected Publications** instead);
  * Time-Sensitive Content.
* **Stakeholder copy.** Clients and the public see a simplified calendar:
  * statuses are only *Scheduled*, *In Production*, *For Review*, *Completed*, *Published* (and *Cancelled*);
  * coordinators, production notes, coordination requirements, talent availability, team assignments and editor names are removed before publishing;
  * a release is *Published* only after the episode's library entry is set to **Published**; until then it reads "expected publication";
  * construction activities are never shown as calendar events; the alerts panel is replaced by *Latest production updates* (last 30 days).
* **Navigation.** Large month and year selectors, plus Previous, Next and Today. You can plan at least 12 months ahead, and as far as the last scheduled item.
* **Month view** (the default on desktop): category colours, a character count on each item, and "+X more". Phones show a simplified month with dots; tap a day to see its activities.
* **Week view:** Monday to Sunday with times and call times. Overlapping schedules are highlighted.
* **Agenda view** (the default on phones): grouped by date, with description, participants, location and status.
* **Search** across episodes, characters, actors and activities.
* **Filters:** episode, character, actor / actress, director, category, status, time-sensitive content, *My schedule only* (talent), plus category toggles.
* **Event details:**
  * title, category, date and times, call time, duration;
  * episode and topic, characters and actors with their status;
  * director, coordinator, location, description;
  * coordination requirements, production notes, supporting files;
  * related announcements and schedule history.
* **Actions in event details** (depend on your role):
  * Confirm Schedule;
  * Edit Schedule;
  * Update Availability;
  * Reschedule;
  * Cancel Event;
  * View Related Episode.
* **Episode shoots.** Confirming or rescheduling an episode shoot uses the same Production Alignment approval: the date applies to the episode everywhere and is recorded in its history.

## Notifications

Notifications are shown at the top of the calendar (portal and phones) and in the internal notification center. They cover:
* newly published schedules;
* shoot date changes;
* **reminders** before shoots, rehearsals and meetings. The default is 7, 3 and 1 day before, plus the same day. Directors and managers change this in *Talent & Availability → Shoot reminders*.
* pending talent confirmations;
* construction-related content opportunities (production team);
* schedule conflicts (urgent coordination);
* cancellations;
* production announcements.

Actors and actresses see only notices about their own schedules.

## Roles

| Role | Access |
|---|---|
| Production admin (administrator, director, project manager) | Create and publish events; edit, confirm, reschedule and cancel schedules; manage talent assignments and actor accounts; approve schedule changes and proposals; configure reminders |
| Director (project director role) | Same as production admin: confirm schedules, assign characters, coordinate filming |
| Production team (production coordinator and other staff) | View; propose events; record talent availability |
| Actor / Actress (`talent` role, client portal) | Their assigned schedules; confirm availability; request adjustments; block dates; notifications |
| Client / stakeholder / owner / executive / public visitor | Published production schedules, episode shoots, characters, announcements and alerts (read only). Actor availability is not shown; only actors see their own answers. |

## Before using it

1. **Publish the updated `firestore.rules`.** They add:
   * the `talent` role;
   * the `availability` collection;
   * talent read access to their own characters;
   * the manager-only reminder settings.
2. Nothing else to do: the production copy publishes itself whenever a director, manager or administrator has the app open. Everyone on the client portal then sees the episode shoots and characters, without actor availability.

## Tests

| Suite | Result |
|---|---|
| Unit: construction never on the calendar, shoots only from the episode database, projected dates never scheduled, alerts and statuses, talent statuses and responses, conflicts, overview cards = filters, search, reminders, talent-only notices, stakeholder copy | 6 new (87 in total) |
| Security rules: talent reads only their own characters and answers, answers only for their own characters, cannot read internal records; staff record on behalf; directors read all; clients and the public read none; reminder settings manager-only | 26 new (176 in total) |
| Browser: Production & Content Calendar | 17 / 17 |
