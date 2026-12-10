# Cast Shoot Reminders (email)

Automatic reminder emails to the actors and actresses of **confirmed** shoots, sent **30, 14, 7 and 3 days** before the first shoot day.
Clients also see the same shoots in the portal: *Production & Content → Upcoming shoots & characters involved*.

## Who gets an email, and when

| Rule | Detail |
|---|---|
| Which shoots | Only **confirmed** ones: dates approved by a manager in Production Alignment, or an episode whose status is *Scheduled* with shoot dates. Tentative, projected or proposed dates never send anything |
| Who | The actor / actress of each character assigned to the episode, using the email saved in *Production & Content Calendar → Talent & Availability*. Characters with no email are listed in the panel and get nothing. A person playing two characters in the same episode gets one email naming both |
| When | 30, 14, 7 and 3 days before the first shoot day (Manila date). When a shoot is confirmed late (for example 10 days ahead), only the reminder due now (14-day) is sent; the missed 30-day one is skipped, never sent late |
| Once only | Every email is logged in `castReminders/{episode}__{shoot start}__{days}__{email}` and never sent twice. If the shoot is rescheduled, the new date gets its own reminders |
| Content | Episode code and title, topic, the person's character(s), shoot dates, call time and location when recorded, and a link to the portal's production page. Nothing estimated |

## Where it runs

- **Server only** (`server/mail/`): the app server checks hourly, and also when a team member opens the Command Center (Cloud Run can pause an idle server). The check is safe to repeat: it only sends reminders that are due and not yet sent.
- Mail goes through Gmail (`smtp.gmail.com`, port 465, TLS) with a **Gmail app password**. No extra package is used.

## Setting it up (administrator)

1. Pick the Gmail account that will send the reminders. In that Google Account, turn on **2-Step Verification**.
2. Open **Security → App passwords** (myaccount.google.com/apppasswords), create one named "Bahay Build" and copy the 16-letter code.
3. In the Command Center: **Production Alignment → Cast reminders**, enter the Gmail address, the app password and a sender name, then **Test and save**. A test email is sent to you first; nothing is saved if Gmail refuses the sign-in.
4. Make sure every actor / actress has an email in **Talent & Availability**.

The app password is stored in Firestore `mailSecrets/gmail`. The security rules deny every browser read and write, so only the server can read it, and no screen or API ever returns it. Server variables `GMAIL_USER`, `GMAIL_APP_PASSWORD` (and optional `GMAIL_FROM_NAME`) override it when set. `APP_URL` gives the link in the email.

**Requirement on the live server:** it must be able to open an outgoing connection to `smtp.gmail.com:465`. AI Studio / Cloud Run allows this by default.

## The panel (managers)

*Production Alignment → Cast reminders*:
- **Sender account**: which Gmail sends, when the last check ran and what it sent; *Send me a test email*. Only the administrator can change or remove the account.
- **Confirmed shoots and their reminders**: every confirmed upcoming shoot, the cast who will be reminded (and who has no email), and each of the four reminders as *Sent*, *Due now*, *Scheduled* or *Not sent (confirmed later)*.
- **Send due reminders now**: lists exactly who will be emailed and asks for confirmation.
- **Sent reminders**: the log, including failures (retried at the next check, up to 5 times).

## Permissions (enforced on the server and in `firestore.rules`)

| Action | Who |
|---|---|
| See the panel, status and log; send due reminders; send a test | Admin, director, manager |
| Change or remove the sender account | Admin |
| Trigger the background check (sends only what is due) | Any internal team member (automatic) |
| Read the app password | Nobody from a browser (server only) |

## Tests

| Suite | Checks |
|---|---|
| Unit (`castReminders.test.ts`): confirmed shoots only, recipients, thresholds, once only, reschedule, plan states, email text, portal announcement, client overview | 106 / 106 (whole unit suite) |
| Security rules: password unreadable / unwritable from any browser; log and status read by managers only, written by the server only | 243 / 243 (whole rules suite) |
| Browser (`castmail.cjs`, with a local stand-in mail server): wrong password rejected, test email, password never returned, confirmation lists recipients, exactly 2 emails to the right people with the right content, never twice, engineer / manager limits, portal page and home | 17 / 17 |
