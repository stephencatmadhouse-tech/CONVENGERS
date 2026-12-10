/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Cast shoot reminders — who is emailed, and when.
 *
 * Only CONFIRMED shoots count: an episode whose shoot dates a manager approved
 * (episodeProduction.approval) or whose status is "Scheduled" with shoot dates.
 * Tentative, projected or proposed dates never send an email.
 *
 * Recipients are the actors / actresses of the characters assigned to the
 * episode who have a saved email (Character.talentEmail). Nobody else.
 *
 * Reminders go out 30, 14, 7 and 3 days before the first shoot day. Each
 * reminder is logged once (castReminders/{key}); the key includes the shoot
 * start date, so a rescheduled shoot starts a fresh set of reminders. When a
 * shoot is confirmed late (e.g. 10 days ahead) only the reminder that is due
 * now (the 14-day one) is sent, never the earlier ones it missed.
 *
 * Shared by the server (sending) and the app (preview and log).
 */

import type { Character, Episode, EpisodeProduction } from '../types/index.ts';
import { diffDays, fmtDate, fmtRange, fmtTime, isValidIso } from './dates.ts';

export const CAST_REMINDER_DAYS = [30, 14, 7, 3] as const;

export interface CastShoot {
  episodeId: string;
  code: string;
  title: string;
  topic?: string;
  start: string;
  end: string;
  location?: string;
  callTime?: string;
  cast: { characterId: string; character: string; actor?: string; email?: string }[];
}

export interface DueReminder {
  /** Log document ID (castReminders/{key}). */
  key: string;
  shoot: CastShoot;
  email: string;
  actor?: string;
  characters: string[];
  /** The reminder milestone (30, 14, 7 or 3). */
  threshold: number;
  daysLeft: number;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isEmail = (s?: string) => !!s && EMAIL.test(s.trim());

export function episodeCode(e: Pick<Episode, 'number' | 'episodeLabel'>): string {
  return e.episodeLabel?.trim() || `EP ${String(e.number).padStart(2, '0')}`;
}

/** Confirmed upcoming shoots (first shoot day today or later), soonest first. */
export function confirmedShoots(episodes: Episode[], records: EpisodeProduction[], characters: Character[], today: string): CastShoot[] {
  const recs = new Map(records.map((r) => [r.id, r]));
  const chars = new Map(characters.map((c) => [c.id, c]));
  const out: CastShoot[] = [];
  for (const e of episodes) {
    if (e.status === 'Completed') continue;
    const rec = recs.get(e.id);
    if (rec?.actualStart) continue;
    let start: string | undefined;
    let end: string | undefined;
    if (rec?.approval && isValidIso(rec.approval.start)) {
      start = rec.approval.start;
      end = isValidIso(rec.approval.end) ? rec.approval.end : start;
    } else if (e.status === 'Scheduled' && isValidIso(e.shootStart)) {
      start = e.shootStart;
      end = isValidIso(e.shootEnd) ? e.shootEnd : start;
    }
    if (!start || !end || start < today) continue;
    const cast = (e.characters || [])
      .map((id) => chars.get(id))
      .filter((c): c is Character => !!c)
      .map((c) => ({
        characterId: c.id,
        character: c.name,
        ...(c.actor?.trim() ? { actor: c.actor.trim() } : {}),
        ...(isEmail(c.talentEmail) ? { email: c.talentEmail!.trim().toLowerCase() } : {}),
      }));
    out.push({
      episodeId: e.id,
      code: episodeCode(e),
      title: e.title?.trim() || 'Episode title to be announced',
      ...(e.topic?.trim() ? { topic: e.topic.trim() } : {}),
      start,
      end,
      ...(e.location?.trim() ? { location: e.location.trim() } : {}),
      ...(rec?.callTime ? { callTime: rec.callTime } : {}),
      cast,
    });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.code.localeCompare(b.code));
}

/** The reminder milestone due now: the smallest of 30/14/7/3 that is ≥ the days left (none beyond 30 days). */
export function thresholdFor(daysLeft: number, days: readonly number[] = CAST_REMINDER_DAYS): number | undefined {
  if (daysLeft < 0) return undefined;
  const fit = [...days].sort((a, b) => a - b).find((d) => daysLeft <= d);
  return fit;
}

export function reminderKey(episodeId: string, start: string, threshold: number, email: string): string {
  return `${episodeId}__${start}__${threshold}d__${email.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`.slice(0, 400);
}

/** Reminders due today that have not been sent yet (one per person per shoot; a person playing two characters gets one email). */
export function dueReminders(shoots: CastShoot[], today: string, sentKeys: Set<string>, days: readonly number[] = CAST_REMINDER_DAYS): DueReminder[] {
  const out: DueReminder[] = [];
  for (const s of shoots) {
    const daysLeft = diffDays(today, s.start);
    const threshold = thresholdFor(daysLeft, days);
    if (threshold === undefined) continue;
    const byEmail = new Map<string, { actor?: string; characters: string[] }>();
    for (const c of s.cast) {
      if (!c.email) continue;
      const cur = byEmail.get(c.email) || { actor: c.actor, characters: [] };
      cur.characters.push(c.character);
      if (!cur.actor && c.actor) cur.actor = c.actor;
      byEmail.set(c.email, cur);
    }
    for (const [email, v] of byEmail) {
      const key = reminderKey(s.episodeId, s.start, threshold, email);
      if (sentKeys.has(key)) continue;
      out.push({ key, shoot: s, email, ...(v.actor ? { actor: v.actor } : {}), characters: v.characters, threshold, daysLeft });
    }
  }
  return out;
}

/** The reminder schedule of one shoot, for the managers' view: each milestone's date and whether it was sent, is due, is still to come or was skipped (the shoot was confirmed after it). */
export function reminderPlan(
  s: CastShoot,
  today: string,
  sentKeys: Set<string>,
  days: readonly number[] = CAST_REMINDER_DAYS,
): { threshold: number; date: string; state: 'sent' | 'due' | 'scheduled' | 'skipped'; sent: number; recipients: number }[] {
  const emails = [...new Set(s.cast.map((c) => c.email).filter((e): e is string => !!e))];
  const left = diffDays(today, s.start);
  const now = thresholdFor(left, days);
  return [...days]
    .sort((a, b) => b - a)
    .map((d) => {
      const t = new Date(`${s.start}T00:00:00Z`);
      t.setUTCDate(t.getUTCDate() - d);
      const date = t.toISOString().slice(0, 10);
      const sent = emails.filter((e) => sentKeys.has(reminderKey(s.episodeId, s.start, d, e))).length;
      const state = sent && sent >= emails.length ? 'sent' : d === now ? 'due' : left > d ? 'scheduled' : sent ? 'sent' : 'skipped';
      return { threshold: d, date, state, sent, recipients: emails.length };
    });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function whenText(daysLeft: number): string {
  if (daysLeft === 0) return 'today';
  if (daysLeft === 1) return 'tomorrow';
  return `in ${daysLeft} days`;
}

/** The reminder email (plain text and HTML). Only facts from the records; nothing estimated. */
export function reminderEmail(r: Pick<DueReminder, 'shoot' | 'actor' | 'characters' | 'daysLeft'>, appUrl?: string): { subject: string; text: string; html: string } {
  const s = r.shoot;
  const dates = fmtRange(s.start, s.end);
  const subject = `Reminder: ${s.code} shoot ${whenText(r.daysLeft)} (${fmtDate(s.start)}) — Convengers Bahay Build`;
  const roles = r.characters.join(', ');
  const lines: [string, string][] = [
    ['Episode', `${s.code} — ${s.title}`],
    ...(s.topic ? ([['Topic', s.topic]] as [string, string][]) : []),
    ['Your character', roles],
    ['Shoot date', dates],
    ...(s.callTime ? ([['Call time', fmtTime(s.callTime) || s.callTime]] as [string, string][]) : []),
    ...(s.location ? ([['Location', s.location]] as [string, string][]) : []),
  ];
  const hello = r.actor ? `Hi ${r.actor},` : 'Hello,';
  const intro = `This is a reminder that the shoot for ${s.code} is ${whenText(r.daysLeft)}. The production team has confirmed the date.`;
  const link = appUrl ? `${appUrl.replace(/\/+$/, '')}/#/portal/production` : '';
  const outro = 'If you can no longer make this date, please tell the production team as soon as possible.';
  const text = [
    hello,
    '',
    intro,
    '',
    ...lines.map(([k, v]) => `${k}: ${v}`),
    '',
    outro,
    ...(link ? ['', `Production calendar: ${link}`] : []),
    '',
    '— Convengers Bahay Build production team',
    '(Automatic reminder sent 30, 14, 7 and 3 days before confirmed shoots.)',
  ].join('\n');
  const html = `<!doctype html><html><body style="margin:0;background:#f4f6fa;font-family:Inter,Segoe UI,Arial,sans-serif;color:#1f2937">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6fa;padding:24px 0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb">
<tr><td style="background:#0B1F3A;color:#ffffff;padding:18px 24px;font-size:16px;font-weight:700;letter-spacing:.04em">CONVENGERS · BAHAY BUILD</td></tr>
<tr><td style="padding:24px">
<p style="margin:0 0 12px;font-size:15px">${esc(hello)}</p>
<p style="margin:0 0 18px;font-size:15px;line-height:1.5">${esc(intro)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:14px">
${lines.map(([k, v]) => `<tr><td style="padding:8px 0;color:#6b7280;width:130px;vertical-align:top">${esc(k)}</td><td style="padding:8px 0;font-weight:600">${esc(v)}</td></tr>`).join('\n')}
</table>
<p style="margin:18px 0 0;font-size:14px;line-height:1.5">${esc(outro)}</p>
${link ? `<p style="margin:18px 0 0"><a href="${esc(link)}" style="display:inline-block;background:#0B1F3A;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;font-size:14px;font-weight:600">Open the production calendar</a></p>` : ''}
</td></tr>
<tr><td style="padding:14px 24px;background:#f9fafb;color:#6b7280;font-size:12px">Convengers Bahay Build production team · automatic reminder sent 30, 14, 7 and 3 days before confirmed shoots.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, text, html };
}

/** A reminder log entry (castReminders/{key}); written by the server only. */
export interface CastReminderLog {
  id: string;
  episodeId: string;
  episode: string;
  title: string;
  start: string;
  end: string;
  threshold: number;
  daysLeft: number;
  email: string;
  actor?: string;
  characters: string[];
  subject: string;
  status: 'sent' | 'failed';
  error?: string;
  attempts: number;
  lastAttemptAt: string;
  sentAt?: string;
  triggeredBy?: string;
}
