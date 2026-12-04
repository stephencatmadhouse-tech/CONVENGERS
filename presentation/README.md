# CONVENGERS BAHAY BUILD — Integrated Monthly Project & Production Alignment deck

An interactive, single-file presentation the Project Manager uses every month with the client, stakeholders, director, construction team, production team and cast.

**Open:** `presentation/dist/convengers-monthly-alignment.html` in any modern browser. No install and no server needed.

For the MEP design meeting, open `presentation/dist/convengers-monthly-alignment.private.html` instead. It is the same deck with the drawing sheets embedded on slide 6. The build writes it only when `src/mep/` exists, and it is never committed.

This file sits outside `public/` on purpose. It holds project data, so the website never serves it (see `archive/README.md`).

## The 13 slides

| # | Slide | Workstream |
|---|---|---|
| 01 | Cover | — |
| 02 | The Bigger Picture: executive overview, overall project health, executive summary | Overview |
| 03 | One Project. Two Workstreams.: management framework, PM as central coordination | Overview |
| 04 | Building Progress Report: accomplishments, ongoing, pending, milestone tracker, concerns | Construction |
| 05 | What's Next in Construction?: Week 1–4 look-ahead, milestone countdown, shoot-affecting activities | Construction |
| 06 | Where Do the Systems Go?: MEP design alignment — plumbing, mechanical and electrical drawing sheets (click to enlarge, zoom and pan) and the placement items to agree against the architectural plans | Construction |
| 07 | Behind the Scenes of Convengers: development, preparation, execution, post-production, episode tracker | Production |
| 08 | Upcoming Shoots & Production Activities: production calendar and upcoming events | Production |
| 09 | Where Construction Meets Production: time-sensitive content, non-time-sensitive content, alerts | Integrated |
| 10 | One Shared Project Calendar: construction and production layers, with milestone ↔ shoot links | Integrated |
| 11 | What Needs Our Attention?: risk and issue tracker, decisions required | Integrated |
| 12 | The Road Ahead: construction and production priorities, Top 5 | Overview |
| 13 | Building Together. Creating Together.: closing and alignment | — |

Episode structure is fixed:

* Episodes 1 and 24 are standalone.
* Episodes 2–23 run 3:00 each: a 1:30 educational segment and a 1:30 film/story segment. Each segment has its own shoot status.

## Look and feel

The styling follows the Convengers Bahay Build **Brand Mood Board**:

* **Palette:** Deep Midnight Navy `#08051F` (primary), Electric Violet `#7A20F5` (accent), Vivid Purple `#B000FF` (energy), Metallic Gold `#F2C94C` (highlight), Silver `#C7CBD6` (neutral), White `#F7F7FB` (clean).
* **Type:** Bebas Neue for titles, section headers and callouts; Montserrat for body text.
* **Elements:** gold brush ribbons for section labels, chrome-silver titles with gold highlights, violet lightning and star-dust backgrounds, glowing navy glass panels.
* **Workstreams:** construction is metallic gold, production is vivid purple, integrated uses both.

The tokens sit at the top of `src/deck.html`, and the brand layer is the last block of its styles.

## Controls

| Key / button | Action |
|---|---|
| ← → / Space / PageUp / PageDown | Previous / next slide (swiping works on touch screens) |
| Top navigation | Jump to Monthly Overview, Construction, Production, Integrated Coordination or Next Month Outlook. A **↩ Back** chip returns you to where you were. |
| **P** / Present | Presentation mode: the toolbars hide and come back when the mouse nears the top or bottom edge |
| **F** | Full screen |
| **G** | Slide overview |
| **E** / Edit data | Data editor (one tab per section; the pencil on any panel opens its tab) |
| Filters | Reporting month, workstream focus, basis filter, baseline tags on/off |

Click any calendar day, event, episode tile, milestone, alert, risk or decision for its details.

## Monthly workflow

1. **Edit data → Project info.** Set the presentation date. It also serves as the "as of" date for countdowns and automatic alerts.
2. **Fill in each tab.** Overview & health, Construction A–C, Milestones, Concerns, Look-ahead, MEP alignment, Production, Episodes, Calendar, Integration, Alerts, Risks, Decisions, Outlook, Closing.
3. **Save the record.** Click **History & files → Download updated deck**. The downloaded HTML contains the presentation plus every month's data. Keep it, or share it, as that month's record.
4. **Start the next report.** Use **History & files → Start a new reporting month**.
   * Carried forward: milestones, episodes, the calendar, ongoing and pending items, open concerns, risks, alerts and decisions.
   * Started empty: accomplishments, summaries, the look-ahead, the outlook, the Top 5 and the closing.
   * Earlier months stay in the history, and you can reopen them from the month selector.

Edits also auto-save in the browser (`localStorage`). Two other ways to move data:

* **Export / Import data (.json)** moves data between computers.
* When the deck is opened as a shared Claude artifact, **Save to the shared deck** publishes a new version for everyone who has access.

## Data rules built into the deck

* **Progress is never estimated.** The overview shows a progress percentage only when the PM enters the actual figure.
* **Every item carries a basis:** **Actual**, **Confirmed**, **Projected**, **Tentative** or **Pending**. Filters can hide any basis.
* **Empty sections show placeholders**, never invented content.
* **Cast availability starts as "not confirmed"** and stays that way until someone ticks it.
* **Decisions are never pre-filled.**
* **AUTO alerts are derived only from dates already in the deck:**
  * milestones that are approaching, or whose date has passed without an update
  * educational shoots that depend on site progress
  * shoot dates that passed without a recorded completion
  * unconfirmed cast
  * work stoppages
  * key site events with no educational coverage linked
* **November 2026 is filled from the PM's approved reports:**
  * Monthly Project Report — November 2026.
  * Weekly Accomplishment Reports for Nov 2–8, 9–15, 16–22 and 23–29.
  * Month-end figures come from the latest week (Nov 23–29), because the monthly report was generated on Nov 15.
  * Slide 2 lists the sources.
* **MEP placement items (slide 6) come from the drawings only:** plumbing ground-floor plan (P-1 to P-3 and 3D views), mechanical ME-1 and ME-2, electrical EE-1 to EE-4.
  * Each item states what to align with the architectural plans. All start **For alignment** (mounting heights **For approval**, per EE note 17).
  * The meeting date, attendees, owners and agreed outcomes stay empty until the meeting sets them.
* **Baseline data is tagged.** The November 2026 report starts from the Master Project Tracker snapshot of Nov 9, 2026 (`src/db/seedData.ts`): milestones, December look-ahead dates, episodes 1–24 and their target shoot windows, and episode remarks.
  * Each imported item is tagged **Tracker baseline** until the PM marks it **✓ Verified**.
  * **History & files → Reset this month to the tracker baseline** restores it.

## Editing the deck itself

| File | Contents |
|---|---|
| `src/deck.html` | Page shell and all styles (design tokens at the top) |
| `src/deck.js` | Data model, slide renderers, calendars, alerts, editor, history, save/load |
| `src/baseline.json` | Tracker baseline, used by **Reset this month to the tracker baseline** |
| `src/data/store.json` | The reporting data the deck opens with: every month's report. To put browser edits back into the repository, use **Export data (.json)**, save the file here, then rebuild. |
| `src/mep/` | **Not in git.** MEP drawing sheets for slide 6 (`manifest.json` plus one image and one `-t.webp` thumbnail per sheet). They are signed engineering drawings, so they stay out of this public repository; `build.mjs` embeds them when the folder exists, and the slide shows a placeholder when it does not. |
| `src/img/` | Official Convengers emblem and wordmark, plus Bahay Build house illustrations from `public/assets/journey/`, with backgrounds removed |

Rebuild after any change:

```bash
node presentation/build.mjs
```
