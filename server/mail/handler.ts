/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Cast shoot reminder emails (/api/mail/*).
 *
 *   GET  /api/mail/status            → sender settings (never the password), last run   (managers)
 *   POST /api/mail/credentials       → save / remove the Gmail address + app password   (admin)
 *   POST /api/mail/test              → send a test email to the signed-in manager       (managers)
 *   POST /api/mail/reminders/run     → { dryRun } preview or send the reminders due now  (managers)
 *   POST /api/mail/reminders/tick    → send due reminders if not run in the last 30 min  (internal users)
 *
 * The Gmail app password is stored in Firestore `mailSecrets/gmail`. The
 * security rules deny every browser read and write (global catch-all), so only
 * this server (Firebase Admin SDK) reads it, and no response ever returns it.
 * Server environment variables GMAIL_USER / GMAIL_APP_PASSWORD, when set,
 * take precedence.
 *
 * Who and when: see src/domain/castReminders.ts (confirmed shoots only; the
 * assigned characters' actors with a saved email; 30 / 14 / 7 / 3 days before).
 * Every reminder is logged in `castReminders/{key}` and is never sent twice.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { driveEnv } from '../drive/config.ts';
import { adminDb, verifyCaller } from '../drive/admin.ts';
import { sendMail, type MailAuth } from './smtp.ts';
import { confirmedShoots, dueReminders, reminderEmail, isEmail, CAST_REMINDER_DAYS, type DueReminder } from '../../src/domain/castReminders.ts';
import { todayIso } from '../../src/domain/dates.ts';
import type { Character, Episode, EpisodeProduction } from '../../src/types/index.ts';

const SECRET = ['mailSecrets', 'gmail'] as const;
const STATUS = ['mailStatus', 'reminders'] as const;
const LOG = 'castReminders';
const MAX_ATTEMPTS = 5;

interface StoredMail {
  user: string;
  appPassword: string;
  fromName?: string;
  savedBy?: string;
  savedAt?: string;
}

function send(res: ServerResponse, status: number, body: unknown) {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage, limit = 32 * 1024): Promise<any> {
  const pre = (req as any).body;
  if (pre && typeof pre === 'object' && !Buffer.isBuffer(pre)) return pre;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    const b = Buffer.isBuffer(c) ? c : Buffer.from(c);
    size += b.length;
    if (size > limit) throw Object.assign(new Error('Request is too large.'), { status: 413 });
    chunks.push(b);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    return {};
  }
}

const db = () => adminDb(driveEnv());

/** Server environment first; otherwise the settings saved from the app. */
async function loadAuth(): Promise<(MailAuth & { source: 'env' | 'app'; savedBy?: string; savedAt?: string }) | null> {
  const eu = (process.env.GMAIL_USER || '').trim();
  const ep = (process.env.GMAIL_APP_PASSWORD || '').trim();
  if (eu && ep) return { user: eu, pass: ep, fromName: (process.env.GMAIL_FROM_NAME || '').trim() || undefined, source: 'env' };
  try {
    const snap = await db().collection(SECRET[0]).doc(SECRET[1]).get();
    const d = snap.exists ? (snap.data() as StoredMail) : null;
    if (!d?.user || !d.appPassword) return null;
    return { user: d.user, pass: d.appPassword, fromName: d.fromName, source: 'app', savedBy: d.savedBy, savedAt: d.savedAt };
  } catch {
    return null;
  }
}

const appUrl = () => (process.env.APP_URL || '').trim() || undefined;

export interface RunResult {
  at: string;
  today: string;
  dryRun: boolean;
  configured: boolean;
  due: { key: string; episode: string; title: string; start: string; threshold: number; daysLeft: number; email: string; actor?: string; characters: string[] }[];
  sent: number;
  failed: { key: string; email: string; error: string }[];
  /** Confirmed upcoming shoots whose assigned characters have no saved email. */
  missingEmail: { episode: string; characters: string[] }[];
}

let running: Promise<RunResult> | null = null;
let lastRunAt = 0;

const view = (r: DueReminder) => ({
  key: r.key,
  episode: r.shoot.code,
  title: r.shoot.title,
  start: r.shoot.start,
  threshold: r.threshold,
  daysLeft: r.daysLeft,
  email: r.email,
  ...(r.actor ? { actor: r.actor } : {}),
  characters: r.characters,
});

/** Works out the reminders due today and (unless dryRun) sends and logs them. Never sends one twice. */
export async function runReminders(opts: { dryRun?: boolean; by?: string } = {}): Promise<RunResult> {
  if (running && !opts.dryRun) return running;
  const job = (async (): Promise<RunResult> => {
    const today = todayIso();
    const at = new Date().toISOString();
    const [eps, recs, chars, logs] = await Promise.all([
      db().collection('episodes').get(),
      db().collection('episodeProduction').get(),
      db().collection('characters').get(),
      db().collection(LOG).get(),
    ]);
    const episodes = eps.docs.map((d) => ({ id: d.id, ...d.data() }) as Episode);
    const records = recs.docs.map((d) => ({ id: d.id, ...d.data() }) as EpisodeProduction);
    const characters = chars.docs.map((d) => ({ id: d.id, ...d.data() }) as Character);
    const logById = new Map(logs.docs.map((d) => [d.id, d.data() as any]));
    const sentKeys = new Set([...logById].filter(([, v]) => v?.status === 'sent' || (v?.attempts || 0) >= MAX_ATTEMPTS).map(([k]) => k));
    const shoots = confirmedShoots(episodes, records, characters, today);
    const due = dueReminders(shoots, today, sentKeys);
    const missingEmail = shoots
      .filter((s) => s.cast.some((c) => !c.email))
      .map((s) => ({ episode: `${s.code} — ${s.title}`, characters: s.cast.filter((c) => !c.email).map((c) => c.character) }));
    const auth = await loadAuth();
    const result: RunResult = { at, today, dryRun: !!opts.dryRun, configured: !!auth, due: due.map(view), sent: 0, failed: [], missingEmail };
    if (opts.dryRun || !auth || !due.length) return result;
    for (const r of due) {
      const mail = reminderEmail(r, appUrl());
      const prev = logById.get(r.key);
      const base = {
        episodeId: r.shoot.episodeId,
        episode: r.shoot.code,
        title: r.shoot.title,
        start: r.shoot.start,
        end: r.shoot.end,
        threshold: r.threshold,
        daysLeft: r.daysLeft,
        email: r.email,
        ...(r.actor ? { actor: r.actor } : {}),
        characters: r.characters,
        subject: mail.subject,
        attempts: (prev?.attempts || 0) + 1,
        lastAttemptAt: new Date().toISOString(),
        ...(opts.by ? { triggeredBy: opts.by } : { triggeredBy: 'schedule' }),
      };
      try {
        await sendMail(auth, { to: r.email, subject: mail.subject, text: mail.text, html: mail.html });
        await db().collection(LOG).doc(r.key).set({ ...base, status: 'sent', sentAt: new Date().toISOString() });
        result.sent++;
      } catch (e) {
        const error = e instanceof Error ? e.message : 'Sending failed';
        await db().collection(LOG).doc(r.key).set({ ...base, status: 'failed', error });
        result.failed.push({ key: r.key, email: r.email, error });
      }
    }
    return result;
  })();
  if (opts.dryRun) return job;
  running = job;
  try {
    const r = await job;
    lastRunAt = Date.now();
    await db()
      .collection(STATUS[0])
      .doc(STATUS[1])
      .set({ lastRunAt: r.at, lastRunBy: opts.by || 'schedule', sent: r.sent, failed: r.failed.length, due: r.due.length, configured: r.configured })
      .catch(() => undefined);
    return r;
  } finally {
    running = null;
  }
}

/** Hourly check while the server runs (Cloud Run may pause an idle server; the app also asks for a check when a team member opens it). */
export function startReminderScheduler(): void {
  if (process.env.CAST_REMINDERS === 'off') return;
  const tick = () => {
    void runReminders()
      .then((r) => {
        if (r.sent || r.failed.length) console.log(`[mail] cast reminders: ${r.sent} sent, ${r.failed.length} failed`);
      })
      .catch((e) => console.error('[mail] reminder check failed', e instanceof Error ? e.message : e));
  };
  setTimeout(tick, 90_000).unref?.();
  setInterval(tick, 60 * 60 * 1000).unref?.();
}

export async function handleMailRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL((req as any).originalUrl || req.url || '/', 'http://x');
  const p = url.pathname.replace(/\/+$/, '');
  try {
    const caller = await verifyCaller(driveEnv(), req.headers.authorization);
    if (!caller) return send(res, 401, { error: 'Sign in required.' });
    if (!caller.internal || !caller.active) return send(res, 403, { error: 'Not permitted.' });

    if (req.method === 'POST' && p === '/api/mail/reminders/tick') {
      if (Date.now() - lastRunAt < 30 * 60 * 1000) return send(res, 200, { skipped: true });
      const r = await runReminders({ by: caller.email });
      return send(res, 200, { sent: r.sent, failed: r.failed.length });
    }

    if (!caller.manager) return send(res, 403, { error: 'Only managers can manage cast reminders.' });

    if (req.method === 'GET' && p === '/api/mail/status') {
      const auth = await loadAuth();
      const st = await db().collection(STATUS[0]).doc(STATUS[1]).get().catch(() => null);
      return send(res, 200, {
        configured: !!auth,
        source: auth?.source || null,
        user: auth?.user || null,
        fromName: auth?.fromName || null,
        savedBy: auth?.savedBy || null,
        savedAt: auth?.savedAt || null,
        days: CAST_REMINDER_DAYS,
        lastRun: st?.exists ? st.data() : null,
        canEdit: caller.role === 'admin' && auth?.source !== 'env',
      });
    }

    if (req.method === 'POST' && p === '/api/mail/credentials') {
      if (caller.role !== 'admin') return send(res, 403, { error: 'Only the administrator can change the sender account.' });
      const body = await readJson(req);
      const ref = db().collection(SECRET[0]).doc(SECRET[1]);
      if (body.remove === true) {
        await ref.delete();
        return send(res, 200, { configured: false });
      }
      const user = String(body.user || '').trim().toLowerCase();
      const pass = String(body.appPassword || '').replace(/\s+/g, '');
      const fromName = String(body.fromName || '').trim().slice(0, 80) || undefined;
      if (!isEmail(user)) return send(res, 400, { error: 'Enter the Gmail address that will send the reminders.' });
      if (!/^[A-Za-z0-9]{16}$/.test(pass)) return send(res, 400, { error: 'The app password is the 16-letter code Google shows when you create it (spaces are fine).' });
      // check the sign-in by sending a test message to the administrator before saving
      try {
        await sendMail(
          { user, pass, fromName },
          {
            to: caller.email,
            subject: 'Convengers Bahay Build — reminder email is set up',
            text: `This test confirms that cast shoot reminders will be sent from ${user}.\n\nReminders go to the actors of confirmed shoots 30, 14, 7 and 3 days before the shoot.`,
          },
        );
      } catch (e) {
        return send(res, 400, { error: e instanceof Error ? e.message : 'The test email could not be sent.' });
      }
      await ref.set({ user, appPassword: pass, ...(fromName ? { fromName } : {}), savedBy: caller.email, savedAt: new Date().toISOString() });
      return send(res, 200, { configured: true, user, testSentTo: caller.email });
    }

    if (req.method === 'POST' && p === '/api/mail/test') {
      const auth = await loadAuth();
      if (!auth) return send(res, 503, { error: 'The sender Gmail account is not set up yet.', code: 'not_configured' });
      try {
        await sendMail(auth, {
          to: caller.email,
          subject: 'Convengers Bahay Build — test reminder email',
          text: `Test email from the cast reminder service (${auth.user}).`,
        });
      } catch (e) {
        return send(res, 502, { error: e instanceof Error ? e.message : 'The test email could not be sent.' });
      }
      return send(res, 200, { sentTo: caller.email });
    }

    if (req.method === 'POST' && p === '/api/mail/reminders/run') {
      const body = await readJson(req);
      const dryRun = body.dryRun !== false;
      const r = await runReminders({ dryRun, by: caller.email });
      if (!dryRun && !r.configured) return send(res, 503, { ...r, error: 'The sender Gmail account is not set up yet.', code: 'not_configured' });
      return send(res, 200, r);
    }

    send(res, 404, { error: 'Not found' });
  } catch (e: any) {
    if (!e?.status) console.error('[mail]', e);
    send(res, e?.status || 500, { error: e instanceof Error ? e.message : 'Unexpected error' });
  }
}
