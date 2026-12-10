/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * CAST REMINDERS (Production Alignment → Cast reminders, managers)
 *
 * Shoot reminder emails to the actors / actresses of CONFIRMED shoots, 30, 14,
 * 7 and 3 days before the first shoot day. The server sends them (hourly
 * check, plus a check whenever a team member opens the app) from a Gmail
 * account with an app password that only the server can read.
 * Rules: src/domain/castReminders.ts · server: server/mail/handler.ts.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { MailCheck, Send, RefreshCw, KeyRound, Trash2 } from 'lucide-react';
import { auth } from '../firebase/config.ts';
import { useStore } from '../firebase/useStore.ts';
import { castReminderLogStore, episodeProductionStore } from '../firebase/opsStores.ts';
import { useCommand } from './context.tsx';
import { Banner, ConfirmDialog, Empty, Field } from './ui.tsx';
import { confirmedShoots, reminderPlan, CAST_REMINDER_DAYS, type CastReminderLog } from '../domain/castReminders.ts';
import { diffDays, fmtDate, fmtRange } from '../domain/dates.ts';

async function api(path: string, body?: unknown): Promise<{ ok: boolean; status: number; data: any }> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth.currentUser) h.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
  try {
    const r = await fetch(path, body === undefined ? { headers: h } : { method: 'POST', headers: h, body: JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: 'The app server cannot be reached.' } };
  }
}

/** Asks the server to send any reminders that are due (at most every 30 minutes; harmless when nothing is due). */
export const CastReminderTick: React.FC = () => {
  useEffect(() => {
    const t = window.setTimeout(() => void api('/api/mail/reminders/tick', {}), 15000);
    return () => window.clearTimeout(t);
  }, []);
  return null;
};

interface MailStatus {
  configured: boolean;
  source: 'env' | 'app' | null;
  user: string | null;
  fromName: string | null;
  savedBy: string | null;
  savedAt: string | null;
  lastRun: { lastRunAt: string; lastRunBy: string; sent: number; failed: number; due: number } | null;
  canEdit: boolean;
}

const STATE_LABEL: Record<string, string> = { sent: 'Sent', due: 'Due now', scheduled: 'Scheduled', skipped: 'Not sent (confirmed later)' };

export const CastReminders: React.FC = () => {
  const { data, today, isManager, isAdmin, actions } = useCommand();
  const recs = useStore(episodeProductionStore);
  const log = useStore(castReminderLogStore, isManager);
  const [status, setStatus] = useState<MailStatus | null>(null);
  const [statusErr, setStatusErr] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'warn' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState({ user: '', appPassword: '', fromName: 'Convengers Bahay Build' });
  const [editing, setEditing] = useState(false);
  const [confirmSend, setConfirmSend] = useState<null | { count: number; list: any[] }>(null);

  const loadStatus = async () => {
    const r = await api('/api/mail/status');
    if (r.ok) {
      setStatus(r.data);
      setStatusErr('');
    } else setStatusErr(r.data?.error || 'The reminder service is not available.');
  };
  useEffect(() => {
    if (isManager) void loadStatus();
  }, [isManager]);

  const shoots = useMemo(() => confirmedShoots(data.episodes, recs.items, data.characters, today), [data.episodes, data.characters, recs.items, today]);
  const sentKeys = useMemo(() => new Set(log.items.filter((l) => l.status === 'sent').map((l) => l.id)), [log.items]);

  if (!isManager) return <Empty>Cast reminders are managed by project managers.</Empty>;

  const saveSender = async () => {
    setBusy('save');
    setMsg(null);
    const r = await api('/api/mail/credentials', form);
    setBusy('');
    if (r.ok) {
      setMsg({ kind: 'ok', text: `Saved. A test email was sent to ${r.data.testSentTo}. Reminders will now be sent from ${r.data.user}.` });
      setForm({ ...form, appPassword: '' });
      setEditing(false);
      void loadStatus();
    } else setMsg({ kind: 'error', text: r.data?.error || 'Could not save the sender account.' });
  };
  const removeSender = async () => {
    setBusy('remove');
    const r = await api('/api/mail/credentials', { remove: true });
    setBusy('');
    setMsg(r.ok ? { kind: 'ok', text: 'The sender account was removed. No reminders will be sent until a new one is saved.' } : { kind: 'error', text: r.data?.error || 'Could not remove it.' });
    void loadStatus();
  };
  const test = async () => {
    setBusy('test');
    const r = await api('/api/mail/test', {});
    setBusy('');
    setMsg(r.ok ? { kind: 'ok', text: `Test email sent to ${r.data.sentTo}.` } : { kind: 'error', text: r.data?.error || 'The test email could not be sent.' });
  };
  const check = async () => {
    setBusy('check');
    setMsg(null);
    const r = await api('/api/mail/reminders/run', { dryRun: true });
    setBusy('');
    if (!r.ok) return setMsg({ kind: 'error', text: r.data?.error || 'Could not check the reminders.' });
    if (!r.data.due.length) return setMsg({ kind: 'ok', text: 'No reminders are due today. Every due reminder has already been sent.' });
    setConfirmSend({ count: r.data.due.length, list: r.data.due });
  };
  const sendNow = async () => {
    setConfirmSend(null);
    setBusy('send');
    const r = await api('/api/mail/reminders/run', { dryRun: false });
    setBusy('');
    if (!r.ok) return setMsg({ kind: 'error', text: r.data?.error || 'The reminders could not be sent.' });
    const f = r.data.failed as { email: string; error: string }[];
    setMsg(
      f.length
        ? { kind: 'warn', text: `${r.data.sent} sent, ${f.length} failed: ${f.map((x) => `${x.email} (${x.error})`).join('; ')}. Failed reminders are retried at the next check.` }
        : { kind: 'ok', text: `${r.data.sent} reminder${r.data.sent === 1 ? '' : 's'} sent.` },
    );
    void loadStatus();
  };

  const missing = shoots.filter((s) => s.cast.some((c) => !c.email));
  return (
    <div className="cr">
      <Banner>
        <b>Who gets reminded, and when.</b> Only <b>confirmed</b> shoots (dates approved by a manager, or an episode marked <i>Scheduled</i>) — never tentative or projected dates. The
        email goes to the actor or actress of each character assigned to the episode, using the email saved in{' '}
        <button type="button" className="cv-linkbtn" onClick={() => actions.navigate('prodcal/talent')}>
          Talent &amp; Availability
        </button>
        . Reminders go out {CAST_REMINDER_DAYS.join(', ')} days before the first shoot day; each is sent once. If a shoot is rescheduled, the reminders start again for the new date.
      </Banner>

      {msg && <Banner kind={msg.kind}>{msg.text}</Banner>}

      <section className="cv-card cr-sec" aria-label="Sender account">
        <div className="cr-h">
          <h3>
            <KeyRound size={17} aria-hidden /> Sender account
          </h3>
          {status?.configured && (
            <div className="cr-actions">
              <button type="button" className="cv-btn sm" onClick={test} disabled={!!busy}>
                {busy === 'test' ? 'Sending…' : 'Send me a test email'}
              </button>
              {status.canEdit && !editing && (
                <button type="button" className="cv-btn sm ghost" onClick={() => setEditing(true)}>
                  Change
                </button>
              )}
              {status.canEdit && (
                <button type="button" className="cv-btn sm ghost danger" onClick={removeSender} disabled={!!busy}>
                  <Trash2 size={14} aria-hidden /> Remove
                </button>
              )}
            </div>
          )}
        </div>
        {statusErr ? (
          <Banner kind="warn">{statusErr} Reminder emails need the app server (they cannot be sent from the browser).</Banner>
        ) : !status ? (
          <p className="cv-dim">Checking…</p>
        ) : status.configured ? (
          <p>
            Reminders are sent from <b>{status.user}</b>
            {status.fromName ? <> as “{status.fromName}”</> : null}.{' '}
            <span className="cv-dim">
              {status.source === 'env' ? 'Set in the server settings.' : status.savedBy ? `Saved by ${status.savedBy}${status.savedAt ? ` on ${fmtDate(status.savedAt.slice(0, 10))}` : ''}.` : ''}
            </span>
            <br />
            <span className="cv-dim">
              {status.lastRun
                ? `Last check ${new Date(status.lastRun.lastRunAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} — ${status.lastRun.sent} sent${status.lastRun.failed ? `, ${status.lastRun.failed} failed` : ''}.`
                : 'No check has run yet.'}
            </span>
          </p>
        ) : (
          <Banner kind="warn">
            <b>Not set up yet — no reminder emails are being sent.</b>{' '}
            {isAdmin ? 'Enter the Gmail account below.' : 'The administrator needs to enter the Gmail account that sends the reminders.'}
          </Banner>
        )}
        {status && (isAdmin && status.source !== 'env') && (!status.configured || editing) && (
          <div className="cr-form">
            <p className="cv-dim" style={{ marginTop: 0 }}>
              Use a Gmail <b>app password</b>, not the normal password: in the Google Account of the sending Gmail, turn on 2-Step Verification, then open <i>Security → App passwords</i>{' '}
              (myaccount.google.com/apppasswords), create one named “Bahay Build”, and paste the 16-letter code here. It is stored on the server only and is never shown again. Saving sends a
              test email to you first.
            </p>
            <div className="cr-grid">
              <Field label="Gmail address that sends the reminders">
                <input className="cv-input" type="email" autoComplete="off" value={form.user} onChange={(e) => setForm({ ...form, user: e.target.value })} />
              </Field>
              <Field label="App password (16 letters)">
                <input className="cv-input" type="password" autoComplete="new-password" value={form.appPassword} onChange={(e) => setForm({ ...form, appPassword: e.target.value })} />
              </Field>
              <Field label="Sender name">
                <input className="cv-input" value={form.fromName} onChange={(e) => setForm({ ...form, fromName: e.target.value })} />
              </Field>
            </div>
            <div className="cr-actions">
              <button type="button" className="cv-btn primary" onClick={saveSender} disabled={!!busy || !form.user || !form.appPassword}>
                {busy === 'save' ? 'Testing and saving…' : 'Test and save'}
              </button>
              {editing && (
                <button type="button" className="cv-btn ghost" onClick={() => setEditing(false)}>
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="cv-card cr-sec" aria-label="Reminder schedule">
        <div className="cr-h">
          <h3>
            <MailCheck size={17} aria-hidden /> Confirmed shoots and their reminders
          </h3>
          <div className="cr-actions">
            <button type="button" className="cv-btn sm primary" onClick={check} disabled={!!busy || !status?.configured} title={status?.configured ? '' : 'Set up the sender account first'}>
              <Send size={14} aria-hidden /> {busy === 'check' || busy === 'send' ? 'Working…' : 'Send due reminders now'}
            </button>
          </div>
        </div>
        {missing.length > 0 && (
          <Banner kind="warn">
            No email saved for: {missing.map((s) => `${s.code} — ${s.cast.filter((c) => !c.email).map((c) => c.character).join(', ')}`).join('; ')}. They will not receive reminders until an email is
            added in Talent &amp; Availability.
          </Banner>
        )}
        {!shoots.length ? (
          <p className="cv-dim">No confirmed upcoming shoots. Reminders start once a shoot date is confirmed.</p>
        ) : (
          <div className="cv-table-wrap">
            <table className="cv-table cr-table">
              <thead>
                <tr>
                  <th>Episode</th>
                  <th>Shoot</th>
                  <th>Cast to remind</th>
                  {[...CAST_REMINDER_DAYS].map((d) => (
                    <th key={d}>{d} days</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shoots.map((s) => {
                  const plan = reminderPlan(s, today, sentKeys);
                  return (
                    <tr key={s.episodeId}>
                      <td>
                        <b>{s.code}</b> {s.title}
                      </td>
                      <td>
                        {fmtRange(s.start, s.end)}
                        <div className="cv-dim">in {diffDays(today, s.start)} days</div>
                      </td>
                      <td>
                        {s.cast.length ? (
                          s.cast.map((c) => (
                            <div key={c.characterId}>
                              {c.character}
                              {c.actor ? ` · ${c.actor}` : ''} {c.email ? <span className="cv-dim">({c.email})</span> : <span className="cr-miss">no email</span>}
                            </div>
                          ))
                        ) : (
                          <span className="cv-dim">No characters assigned</span>
                        )}
                      </td>
                      {plan.map((p) => (
                        <td key={p.threshold}>
                          <span className={`cr-st ${p.state}`}>{STATE_LABEL[p.state]}</span>
                          <div className="cv-dim">{fmtDate(p.date)}</div>
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="cv-card cr-sec" aria-label="Sent reminders">
        <div className="cr-h">
          <h3>
            <RefreshCw size={17} aria-hidden /> Sent reminders
          </h3>
        </div>
        {!log.items.length ? (
          <p className="cv-dim">No reminder emails have been sent yet.</p>
        ) : (
          <div className="cv-table-wrap">
            <table className="cv-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Episode</th>
                  <th>Reminder</th>
                  <th>To</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {log.items.slice(0, 100).map((l: CastReminderLog) => (
                  <tr key={l.id}>
                    <td>{new Date(l.sentAt || l.lastAttemptAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
                    <td>
                      <b>{l.episode}</b> {l.title}
                      <div className="cv-dim">Shoot {fmtRange(l.start, l.end)}</div>
                    </td>
                    <td>{l.threshold}-day</td>
                    <td>
                      {l.actor || l.characters.join(', ')} <span className="cv-dim">({l.email})</span>
                    </td>
                    <td>{l.status === 'sent' ? <span className="cr-st sent">Sent</span> : <span className="cr-st failed" title={l.error}>Failed ({l.attempts}×): {l.error}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {confirmSend && (
        <ConfirmDialog
          title={`Send ${confirmSend.count} reminder email${confirmSend.count === 1 ? '' : 's'}?`}
          confirmLabel="Send now"
          message={
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {confirmSend.list.map((d) => (
                <li key={d.key}>
                  {d.episode} ({fmtDate(d.start)}, {d.threshold}-day reminder) → {d.actor || d.characters.join(', ')} &lt;{d.email}&gt;
                </li>
              ))}
            </ul>
          }
          onConfirm={sendNow}
          onCancel={() => setConfirmSend(null)}
        />
      )}
    </div>
  );
};
