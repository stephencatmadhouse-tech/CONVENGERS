/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Internal views of the CONVENGERS PRODUCTION & CONTENT CALENDAR:
 *   Calendar — the same calendar stakeholders and talent see, on live data, with the production
 *              actions (confirm, edit, reschedule, cancel, record availability, open the episode).
 *   Talent & Availability — consolidated availability overview, schedule conflicts, adjustment
 *              requests, actor / actress accounts for each character, reminder settings.
 * Writes go to the original records (episodes via the Production Alignment actions, calendar
 * entries, availability responses, character records).
 */

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Bell, Save, UserCheck, Users } from 'lucide-react';
import { useCommand } from './context.tsx';
import { Banner, Empty } from './ui.tsx';
import { useStore } from '../firebase/useStore.ts';
import { availabilityStore, characterStore, episodeProductionStore, eventStore, portalStore } from '../firebase/opsStores.ts';
import type { AvailabilityResponse, CalendarEvent, Character } from '../types/index.ts';
import { ContentCalendar, type CCActions } from '../portal/ContentCalendar.tsx';
import { CONFIG_ID, DEFAULT_REMINDER_DAYS, TALENT_TONE, calendarItems, conflicts, normalizeReminderDays, type CCItem } from '../domain/contentCalendar.ts';
import { changeEntry, portalEventId, type PortalEventContent } from '../domain/productionCalendar.ts';
import { fmtDate, fmtRange, addDays } from '../domain/dates.ts';
import { PublishBar, useEditing, useProductionData } from './ProductionAlignmentAdmin.tsx';
import { syncPortal } from './ProductionCalendarAdmin.tsx';
import '../portal/contentCalendar.css';

const nowIso = () => new Date().toISOString();

function useCalendarActions(events: CalendarEvent[], onEdit: (e: CalendarEvent | 'new', pre?: Partial<CalendarEvent>) => void): CCActions {
  const { isManager, canEdit, user, actions } = useCommand();
  const live = useProductionData();
  const ed = useEditing();
  const portal = useStore(portalStore, isManager);
  const answers = useStore(availabilityStore);
  const updateEvent = async (e: CalendarEvent, patch: Partial<CalendarEvent>, label: string) => {
    const at = nowIso();
    const next: CalendarEvent = { ...e, ...patch, updatedAt: at, updatedBy: user.name };
    next.done = next.status === 'Completed';
    const ch = changeEntry(e, next, user.name, at);
    next.history = [...(e.history || []), ...(ch ? [ch] : [])];
    try {
      const where = await eventStore.put(next);
      if (isManager && next.published) await syncPortal(next, user.name, portal.items.find((r) => r.id === portalEventId(e.id))?.content as PortalEventContent | undefined);
      actions.toast(where === 'local' ? 'Saved on this device only — the shared database refused the change' : label);
    } catch (err) {
      actions.toast(`Not saved: ${err instanceof Error ? err.message : 'permission denied'}`);
    }
  };
  const eventOf = (i: CCItem) => events.find((e) => e.id === i.ref);
  const episodeOf = (i: CCItem) => live.data.episodes.find((e) => e.id === i.episodeId);
  return {
    onNew: canEdit ? () => onEdit('new') : undefined,
    onEdit: (i) => {
      const e = eventOf(i);
      if (e) onEdit(e);
    },
    onConfirm: async (i) => {
      if (i.source === 'episode') {
        const ep = episodeOf(i);
        if (!ep) return;
        const r = ep.proposed || ep.target || ep.shown!;
        if (await ed.patchHelper.approve(ep, { start: r.start, end: r.end }, 'Confirmed from the Production & Content Calendar', live.data)) actions.toast(`${ep.code} shoot confirmed for ${fmtRange(r.start, r.end)}`);
      } else {
        const e = eventOf(i);
        if (e) await updateEvent(e, { status: 'Confirmed' }, 'Schedule confirmed');
      }
    },
    onCancel: async (i) => {
      const e = eventOf(i);
      if (e && window.confirm(`Cancel "${e.title}"? Everyone who can see it is notified.`)) await updateEvent(e, { status: 'Cancelled' }, 'Event cancelled');
    },
    onReschedule: async (i, r) => {
      if (i.source === 'episode') {
        const ep = episodeOf(i);
        if (!ep) return;
        const ok = isManager ? await ed.patchHelper.approve(ep, r, 'Rescheduled from the Production & Content Calendar', live.data) : await ed.patchHelper.propose(ep, r, 'Proposed from the Production & Content Calendar');
        if (ok) actions.toast(isManager ? `${ep.code} rescheduled to ${fmtRange(r.start, r.end)}` : `${ep.code}: new date proposed — awaiting director approval`);
      } else {
        const e = eventOf(i);
        if (e) await updateEvent(e, { date: r.start, endDate: r.end !== r.start ? r.end : undefined, status: e.status === 'Cancelled' ? 'Scheduled' : 'Rescheduled' }, `Rescheduled to ${fmtRange(r.start, r.end)}`);
      }
    },
    onAvailability: canEdit
      ? async (i, characterId, status, note, range) => {
          const targetType: AvailabilityResponse['targetType'] = i ? (i.source === 'episode' ? 'episode' : 'event') : 'dates';
          const targetId = i ? i.ref : `U-${Date.now().toString(36)}`;
          const id = `${characterId}__${targetId}`;
          const prev = answers.items.find((a) => a.id === id);
          const next: AvailabilityResponse = {
            id,
            characterId,
            targetType,
            targetId,
            status,
            by: `${user.name} (production team)`,
            byEmail: (user.email || '').toLowerCase(),
            at: nowIso(),
            ...(note ? { note } : {}),
            ...(range ? { start: range.start, end: range.end } : {}),
            history: [...(prev?.history || []), ...(prev ? [{ at: prev.at, status: prev.status, by: prev.by, ...(prev.note ? { note: prev.note } : {}) }] : [])],
          };
          try {
            const where = await availabilityStore.put(next);
            actions.toast(where === 'local' ? 'Saved on this device only — publish the latest database rules' : `Availability recorded: ${status}`);
          } catch (err) {
            actions.toast(`Not saved: ${err instanceof Error ? err.message : 'permission denied'}`);
          }
        }
      : undefined,
    onViewEpisode: (i) => i.episodeId && actions.navigate(`palign/episodes/id=${encodeURIComponent(i.episodeId)}`),
  };
}

export const ContentCalendarAdmin: React.FC<{ events: CalendarEvent[]; onEdit: (e: CalendarEvent | 'new', pre?: Partial<CalendarEvent>) => void }> = ({ events, onEdit }) => {
  const { isManager, canEdit } = useCommand();
  const live = useProductionData();
  const acts = useCalendarActions(events, onEdit);
  return (
    <>
      <PublishBar p={live.publicData} />
      <ContentCalendar
        data={live.data}
        viewer={{ mode: 'internal', canManage: isManager, canStaff: canEdit }}
        actions={acts}
        note="Live data. Stakeholders and talent see published, stakeholder-visible events and episode shoots once Production Alignment is published; the public sees published events only."
      />
    </>
  );
};

// ---------------------------------------------------------------------------
// Talent & availability
// ---------------------------------------------------------------------------
export const TalentAvailability: React.FC = () => {
  const { isManager, data, today, user, actions } = useCommand();
  const live = useProductionData();
  const answers = useStore(availabilityStore);
  const recs = useStore(episodeProductionStore);
  const items = useMemo(() => calendarItems(live.data), [live.data]);
  const clash = useMemo(() => conflicts(items, today), [items, today]);
  const horizon = addDays(today, 90);
  const upcoming = items.filter((i) => i.end >= today && i.start <= horizon && i.status !== 'Cancelled' && i.status !== 'Completed' && i.people.length && i.source !== 'unavailable');
  const rows = useMemo(() => {
    const m = new Map<string, { id: string; name: string; actor?: string; items: { i: CCItem; status: string }[] }>();
    upcoming.forEach((i) =>
      i.people.forEach((p) => {
        const cur = m.get(p.id) || { id: p.id, name: p.name, actor: p.actor, items: [] };
        cur.items.push({ i, status: p.status });
        m.set(p.id, cur);
      })
    );
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [upcoming]);
  const requests = answers.items.filter((a) => a.status === 'Adjustment requested');
  const blocked = answers.items.filter((a) => a.targetType === 'dates' && a.status === 'Unavailable' && (a.end || a.start || '') >= today);
  const charName = (id: string) => data.characters.find((c) => c.id === id);
  const targetTitle = (a: AvailabilityResponse) =>
    a.targetType === 'episode' ? live.data.episodes.find((e) => e.id === a.targetId)?.code + ' — ' + (live.data.episodes.find((e) => e.id === a.targetId)?.title || '') : live.data.calendar?.events.find((e) => e.id === a.targetId)?.title || a.targetId;

  const cfg = recs.items.find((r) => r.id === CONFIG_ID);
  const [days, setDays] = useState<number[] | null>(null);
  const cur = days || normalizeReminderDays(cfg?.reminderDays);
  const saveCfg = async () => {
    try {
      const where = await episodeProductionStore.put({ ...(cfg || { id: CONFIG_ID }), id: CONFIG_ID, reminderDays: normalizeReminderDays(cur), updatedAt: nowIso(), updatedBy: user.name });
      actions.toast(where === 'local' ? 'Saved on this device only' : 'Reminder schedule saved');
      setDays(null);
    } catch (err) {
      actions.toast(`Not saved: ${err instanceof Error ? err.message : 'permission denied'}`);
    }
  };

  return (
    <div className="cc">
      <section className="cc-card">
        <div className="cc-sec-h">
          <h2>
            <AlertTriangle size={18} aria-hidden /> Schedule conflicts
          </h2>
        </div>
        {clash.length ? (
          <ul className="cc-clash">
            {clash.map((c, n) => (
              <li key={n} className={c.confirmed ? 'critical' : 'warn'}>
                <b>{c.actor ? `${c.actor} (${c.character})` : c.character}</b> is {c.confirmed ? 'confirmed for' : 'booked on'} <b>{c.a.title}</b> ({fmtDate(c.a.start)}
                {c.a.location ? `, ${c.a.location}` : ''}) and <b>{c.b.title}</b> ({fmtDate(c.b.start)}
                {c.b.location ? `, ${c.b.location}` : ''}) at overlapping times.
              </li>
            ))}
          </ul>
        ) : (
          <p className="pc-empty">No conflicting talent assignments.</p>
        )}
      </section>

      <section className="cc-card">
        <div className="cc-sec-h">
          <h2>
            <UserCheck size={18} aria-hidden /> Consolidated availability — next 90 days
          </h2>
        </div>
        {rows.length ? (
          <div className="cc-tablewrap">
            <table className="cv-table cc-table">
              <thead>
                <tr>
                  <th>Character</th>
                  <th>Actor / actress</th>
                  <th>Assignments</th>
                  <th>Status per schedule</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <b>{r.name}</b>
                    </td>
                    <td>{r.actor || <span className="cv-dim">Not recorded</span>}</td>
                    <td>
                      {r.items.length}
                      <div className="cv-dim">
                        {r.items.filter((x) => x.status === 'CONFIRMED FOR SHOOT').length} confirmed · {r.items.filter((x) => x.status === 'PENDING CONFIRMATION').length} pending ·{' '}
                        {r.items.filter((x) => x.status === 'UNAVAILABLE').length} unavailable
                      </div>
                    </td>
                    <td>
                      <div className="cc-ic-people">
                        {r.items.map(({ i, status }) => (
                          <span key={i.id} className={`cc-pp ${TALENT_TONE[status as keyof typeof TALENT_TONE]}`} title={`${i.title} — ${status}`}>
                            {fmtDate(i.start, false)} · {i.episodeCode || i.title}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No character assignments in the next 90 days.</Empty>
        )}
      </section>

      <section className="cc-card">
        <div className="cc-sec-h">
          <h2>
            <Bell size={18} aria-hidden /> Adjustment requests and blocked dates
          </h2>
        </div>
        {requests.length || blocked.length ? (
          <ul className="cc-rel">
            {requests.map((a) => (
              <li key={a.id}>
                <b>{charName(a.characterId)?.actor || charName(a.characterId)?.name || a.characterId}</b> requested an adjustment for <b>{targetTitle(a)}</b>
                {a.start ? ` — preferred ${fmtRange(a.start, a.end)}` : ''}
                {a.note ? ` · “${a.note}”` : ''} <span className="cv-dim">({new Date(a.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })})</span>
              </li>
            ))}
            {blocked.map((a) => (
              <li key={a.id}>
                <b>{charName(a.characterId)?.actor || charName(a.characterId)?.name || a.characterId}</b> unavailable {fmtRange(a.start, a.end)}
                {a.note ? ` · “${a.note}”` : ''}
              </li>
            ))}
          </ul>
        ) : (
          <p className="pc-empty">No adjustment requests or blocked dates.</p>
        )}
      </section>

      <CastAccounts canEdit={isManager} />

      <section className="cc-card">
        <div className="cc-sec-h">
          <h2>
            <Bell size={18} aria-hidden /> Shoot reminders
          </h2>
        </div>
        <p className="cc-dim cc-sec-note">Reminders appear in the notification panels of the portal, the phone layout and the internal notification center, on these days before each shoot, rehearsal or meeting.</p>
        <div className="cc-rem">
          {[14, 7, 5, 3, 2, 1, 0].map((d) => (
            <label key={d} className="cc-chk">
              <input type="checkbox" disabled={!isManager} checked={cur.includes(d)} onChange={(e) => setDays(e.target.checked ? [...cur, d] : cur.filter((x) => x !== d))} />{' '}
              {d === 0 ? 'Same day' : `${d} day${d === 1 ? '' : 's'} before`}
            </label>
          ))}
          {isManager && (
            <button type="button" className="cc-btn sm primary" disabled={!days} onClick={saveCfg}>
              <Save size={14} aria-hidden /> Save reminders
            </button>
          )}
        </div>
        {!cfg && <p className="cv-dim">Using the default schedule: {DEFAULT_REMINDER_DAYS.map((d) => (d === 0 ? 'same day' : `${d} days`)).join(', ')} before.</p>}
      </section>
    </div>
  );
};

const CastAccounts: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const { data, user, actions } = useCommand();
  const [edit, setEdit] = useState<Record<string, { actor: string; email: string }>>({});
  const save = async (c: Character) => {
    const v = edit[c.id];
    if (!v) return;
    const email = v.email.trim().toLowerCase();
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return actions.toast('Enter a valid sign-in email');
    const next: Character = { ...c, actor: v.actor.trim() || undefined, talentEmail: email || undefined, updatedAt: nowIso(), updatedBy: user.name };
    Object.keys(next).forEach((k) => (next as any)[k] === undefined && delete (next as any)[k]);
    try {
      const where = await characterStore.put(next);
      actions.toast(where === 'local' ? 'Saved on this device only' : `${c.name} updated`);
      setEdit(({ [c.id]: _x, ...rest }) => rest);
    } catch (err) {
      actions.toast(`Not saved: ${err instanceof Error ? err.message : 'permission denied'}`);
    }
  };
  const chars = [...data.characters].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <section className="cc-card">
      <div className="cc-sec-h">
        <h2>
          <Users size={18} aria-hidden /> Characters, actors and actress accounts
        </h2>
      </div>
      <Banner kind="info">
        To let an actor or actress confirm their own availability: (1) an administrator gives their account the <b>Actor / Actress</b> role in User Management, and (2) enter the same sign-in email
        here for their character. They then see their schedule in the client portal. The same email receives the automatic shoot reminders (30, 14, 7 and 3 days before each
        confirmed shoot — see Production Alignment → Cast reminders).
      </Banner>
      <div className="cc-tablewrap">
        <table className="cv-table cc-table">
          <thead>
            <tr>
              <th>Character</th>
              <th>Actor / actress</th>
              <th>Email (sign-in &amp; reminders)</th>
              {canEdit && <th />}
            </tr>
          </thead>
          <tbody>
            {chars.map((c) => {
              const v = edit[c.id] || { actor: c.actor || '', email: c.talentEmail || '' };
              const dirty = !!edit[c.id];
              return (
                <tr key={c.id}>
                  <td>
                    <b>{c.name}</b>
                  </td>
                  <td>
                    {canEdit ? (
                      <input className="cv-input" aria-label={`${c.name} actor`} value={v.actor} onChange={(e) => setEdit({ ...edit, [c.id]: { ...v, actor: e.target.value } })} />
                    ) : (
                      c.actor || <span className="cv-dim">—</span>
                    )}
                  </td>
                  <td>
                    {canEdit ? (
                      <input className="cv-input" type="email" aria-label={`${c.name} sign-in email`} value={v.email} onChange={(e) => setEdit({ ...edit, [c.id]: { ...v, email: e.target.value } })} />
                    ) : c.talentEmail ? (
                      'Linked'
                    ) : (
                      <span className="cv-dim">Not linked</span>
                    )}
                  </td>
                  {canEdit && (
                    <td>
                      <button type="button" className="cc-btn sm" disabled={!dirty} onClick={() => save(c)} aria-label={`Save ${c.name}`}>
                        Save
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
