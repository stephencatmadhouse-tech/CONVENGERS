/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * CONVENGERS PRODUCTION & CONTENT CALENDAR
 *
 * The calendar shows PRODUCTION AND CONTENT ACTIVITIES ONLY:
 *   content shoots · talent availability · production meetings · rehearsals & preparation ·
 *   content deadlines · announcements.
 *
 * Sources (nothing duplicated, nothing invented):
 *   episodes (+ episodeProduction)  → episode shoots (target / confirmed / filmed dates), release targets
 *   events (production categories) → meetings, rehearsals, deadlines, announcements, talent and extra shoots
 *   characters                       → characters and their actors / actresses
 *   availability                     → the talent's own confirmations and blocked dates
 *   construction register            → BACKGROUND ONLY: construction-related production alerts.
 *                                      Construction activities never become calendar items, and a
 *                                      construction date is never turned into a shoot date.
 */

import type { AvailabilityResponse, CalendarEvent, Character, EventStatus, ProdCategory } from '../types/index.ts';
import type { PortalProduction, PPEpisode, PPMilestone } from './productionAlignment.ts';
import { samePlace } from './productionAlignment.ts';
import { CATEGORY, productionCategoryOf, statusOf, type PortalEventContent } from './productionCalendar.ts';
import { addDays, diffDays, fmtDate, fmtRange, isValidIso, overlaps } from './dates.ts';

export const CC_TITLE = 'CONVENGERS PRODUCTION & CONTENT CALENDAR';
export const CC_SUBTITLE = 'Plan ahead. Coordinate production. Create meaningful stories.';
export const DEFAULT_REMINDER_DAYS = [7, 3, 1, 0];
export const CONFIG_ID = 'CONFIG';

export type TalentStatus = 'AVAILABLE' | 'PENDING CONFIRMATION' | 'UNAVAILABLE' | 'CONFIRMED FOR SHOOT';
export const TALENT_TONE: Record<TalentStatus, 'good' | 'warn' | 'bad' | 'info'> = {
  AVAILABLE: 'info',
  'PENDING CONFIRMATION': 'warn',
  UNAVAILABLE: 'bad',
  'CONFIRMED FOR SHOOT': 'good',
};

/** Client-safe production event (signed-in portal and internal views). */
export interface CCEvent {
  id: string;
  title: string;
  category: ProdCategory;
  sub?: string;
  description?: string;
  start: string;
  end: string;
  startTime?: string;
  endTime?: string;
  callTime?: string;
  duration?: string;
  location?: string;
  status: EventStatus;
  episodeId?: string;
  topic?: string;
  characters: string[];
  director?: string;
  coordinator?: string;
  productionNotes?: string;
  coordination?: string[];
  photos: { url: string; caption: string }[];
  attachments: { title: string; url: string }[];
  update?: PortalEventContent['update'];
  history: { at: string; by?: string; action: string; from?: string; to?: string }[];
  /** Internal views only: not visible to stakeholders (internal-only or proposed). */
  internal?: boolean;
  proposed?: boolean;
  published?: boolean;
}

export interface CalendarContent {
  events: CCEvent[];
  cast: { id: string; name: string; actor?: string }[];
  /** Talent answers without emails (event answers and blocked dates). */
  responses: { id: string; characterId: string; targetType: AvailabilityResponse['targetType']; targetId: string; status: AvailabilityResponse['status']; note?: string; start?: string; end?: string; at: string }[];
  reminderDays: number[];
}

const slotText = (s?: { date?: string; endDate?: string; time?: string }) =>
  s?.date ? `${s.date}${s.endDate && s.endDate !== s.date ? ` – ${s.endDate}` : ''}${s.time ? ` ${s.time}` : ''}` : undefined;

/** Production event from a calendar entry — null for construction-related entries. */
export function toCCEvent(e: CalendarEvent, opts: { withEditors?: boolean } = {}): CCEvent | null {
  const category = productionCategoryOf(e);
  if (!category || !isValidIso(e.date)) return null;
  return {
    id: e.id,
    title: e.title,
    category,
    ...(e.subcategory ? { sub: e.subcategory } : {}),
    ...(e.description?.trim() ? { description: e.description.trim() } : {}),
    start: e.date,
    end: e.endDate && e.endDate >= e.date ? e.endDate : e.date,
    ...(e.time ? { startTime: e.time } : {}),
    ...(e.endTime ? { endTime: e.endTime } : {}),
    ...(e.callTime ? { callTime: e.callTime } : {}),
    ...(e.duration?.trim() ? { duration: e.duration.trim() } : {}),
    ...(e.location?.trim() ? { location: e.location.trim() } : {}),
    status: statusOf(e),
    ...(e.episodeId ? { episodeId: e.episodeId } : {}),
    ...(e.topic?.trim() ? { topic: e.topic.trim() } : {}),
    characters: e.characters || [],
    ...(e.director?.trim() ? { director: e.director.trim() } : {}),
    ...(e.coordinator?.trim() ? { coordinator: e.coordinator.trim() } : {}),
    ...(e.productionNotes?.trim() ? { productionNotes: e.productionNotes.trim() } : {}),
    ...(e.coordination?.trim() ? { coordination: e.coordination.split('\n').map((x) => x.trim()).filter(Boolean) } : {}),
    photos: (e.photos || []).map((p) => ({ url: `/api/drive/file/${encodeURIComponent(p.fileId)}`, caption: p.caption || '' })),
    attachments: (e.attachments || []).filter((x) => x.fileId).map((x) => ({ title: x.title, url: `/api/drive/file/${encodeURIComponent(x.fileId!)}` })),
    history: (e.history || []).map((h) => ({ at: h.at, ...(opts.withEditors ? { by: h.by } : {}), action: h.action, from: slotText(h.from), to: slotText(h.to) })),
    ...(e.visibility !== 'stakeholder' ? { internal: true } : {}),
    ...(e.approval === 'proposed' ? { proposed: true, internal: true } : {}),
    ...(e.published ? { published: true } : {}),
  };
}

/**
 * Calendar data. `internal: true` keeps internal-only events and proposals and the editors' names
 * (internal app); otherwise only published, stakeholder-visible events (client portal copy).
 */
export function calendarContent(input: {
  events: CalendarEvent[];
  characters: Character[];
  responses?: AvailabilityResponse[];
  reminderDays?: number[];
  internal?: boolean;
}): CalendarContent {
  const events = input.events
    .filter((e) => input.internal || (e.visibility === 'stakeholder' && e.approval !== 'proposed' && e.published))
    .map((e) => toCCEvent(e, { withEditors: input.internal }))
    .filter((e): e is CCEvent => !!e);
  return {
    events,
    cast: input.characters.map((c) => ({ id: c.id, name: c.name, ...(c.actor?.trim() ? { actor: c.actor.trim() } : {}) })).sort((a, b) => a.name.localeCompare(b.name)),
    responses: (input.responses || []).map((r) => ({
      id: r.id,
      characterId: r.characterId,
      targetType: r.targetType,
      targetId: r.targetId,
      status: r.status,
      at: r.at,
      ...(r.note ? { note: r.note } : {}),
      ...(r.start ? { start: r.start } : {}),
      ...(r.end ? { end: r.end } : {}),
    })),
    reminderDays: normalizeReminderDays(input.reminderDays),
  };
}

export function normalizeReminderDays(d?: number[]): number[] {
  const v = (d && d.length ? d : DEFAULT_REMINDER_DAYS).map((n) => Math.round(Number(n))).filter((n) => Number.isFinite(n) && n >= 0 && n <= 60);
  return [...new Set(v)].sort((a, b) => b - a);
}

// ---------------------------------------------------------------------------
// Calendar items (what the calendar shows)
// ---------------------------------------------------------------------------
export interface CCPerson {
  id: string;
  name: string;
  actor?: string;
  role?: string;
  status: TalentStatus;
  /** Public copy: availability not published (the status is not meaningful). */
  hidden?: boolean;
  note?: string;
  request?: { start?: string; end?: string };
}

export interface CCItem {
  id: string;
  source: 'episode' | 'release' | 'event' | 'unavailable';
  category: ProdCategory;
  sub?: string;
  title: string;
  episodeId?: string;
  episodeCode?: string;
  episodeTitle?: string;
  topic?: string;
  description?: string;
  start: string;
  end: string;
  startTime?: string;
  endTime?: string;
  callTime?: string;
  duration?: string;
  location?: string;
  people: CCPerson[];
  director?: string;
  coordinator?: string;
  notes?: string;
  coordination: string[];
  status: string;
  tone: 'neutral' | 'good' | 'info' | 'warn' | 'bad' | 'done';
  confirmed: boolean;
  /** Needs a confirmation or coordination step. */
  pending: boolean;
  timeSensitive: boolean;
  /** Construction activity this content depends on (names only — for context, never shown as a calendar item). */
  constructionRef?: string[];
  update?: CCEvent['update'];
  history: CCEvent['history'];
  photos: CCEvent['photos'];
  attachments: CCEvent['attachments'];
  internal?: boolean;
  proposed?: boolean;
  /** Source record ID (episode ID or calendar entry ID). */
  ref: string;
}

const EP_STATUS: Record<string, { label: string; tone: CCItem['tone'] }> = {
  Completed: { label: 'Completed', tone: 'done' },
  Confirmed: { label: 'Confirmed', tone: 'good' },
  'For Review': { label: 'For Review', tone: 'warn' },
  'Awaiting Construction Confirmation': { label: 'Awaiting Confirmation', tone: 'info' },
  Rescheduled: { label: 'Rescheduled', tone: 'warn' },
  Tentative: { label: 'Awaiting Confirmation', tone: 'neutral' },
};
const EV_TONE: Record<EventStatus, CCItem['tone']> = { Scheduled: 'neutral', Confirmed: 'good', Ongoing: 'info', Completed: 'done', Rescheduled: 'warn', Postponed: 'warn', Cancelled: 'bad' };

/** Stakeholder status vocabulary (public copy). */
export type StakeholderStatus = 'Scheduled' | 'In Production' | 'For Review' | 'Completed' | 'Published' | 'Cancelled';
const SH_TONE: Record<StakeholderStatus, CCItem['tone']> = { Scheduled: 'neutral', 'In Production': 'info', 'For Review': 'warn', Completed: 'done', Published: 'good', Cancelled: 'bad' };

/**
 * Plain status for stakeholders. "Published" only when the episode's educational content was released
 * (library visibility Published) — never inferred from a date.
 */
export function stakeholderStatus(i: Pick<CCItem, 'source' | 'status' | 'start' | 'end' | 'confirmed'>, today: string, released: boolean): StakeholderStatus {
  if (i.status === 'Cancelled') return 'Cancelled';
  if (i.source === 'release') return released ? 'Published' : 'Scheduled';
  if (i.source === 'episode') {
    if (i.status === 'Completed') return released ? 'Published' : 'Completed';
    if (i.status === 'For Review') return 'For Review';
    if (i.confirmed && i.start <= today && today <= i.end) return 'In Production';
    return 'Scheduled';
  }
  if (i.status === 'Completed') return 'Completed';
  if (i.status === 'Ongoing') return 'In Production';
  return 'Scheduled';
}

function talentStatus(a: 'Available' | 'Pending' | 'Unavailable' | undefined, confirmed: boolean): TalentStatus {
  if (a === 'Unavailable') return 'UNAVAILABLE';
  if (a === 'Available') return confirmed ? 'CONFIRMED FOR SHOOT' : 'AVAILABLE';
  return 'PENDING CONFIRMATION';
}

export function calendarItems(p: PortalProduction): CCItem[] {
  const cal = p.calendar || { events: [], cast: [], responses: [], reminderDays: DEFAULT_REMINDER_DAYS };
  const castById = new Map([...cal.cast, ...p.characters].map((c) => [c.id, c]));
  const resp = new Map(cal.responses.map((r) => [r.id, r]));
  const ms = new Map(p.milestones.map((m) => [m.id, m]));
  const hide = !!p.availabilityHidden;
  const out: CCItem[] = [];

  // 1. episode shoots (only dates set by the production team — never a projected construction date)
  p.episodes.forEach((e) => {
    if (!e.shown || e.shown.kind === 'projected' || e.status === 'Not Scheduled') return;
    const confirmed = !!e.confirmed || e.status === 'Completed';
    const st = EP_STATUS[e.status] || { label: e.status, tone: 'neutral' as const };
    const people: CCPerson[] = e.cast.map((c) => ({
      id: c.id,
      name: c.name,
      ...(c.actor ? { actor: c.actor } : {}),
      ...(c.role ? { role: c.role } : {}),
      status: talentStatus(c.availability, !!e.confirmed),
      ...(hide ? { hidden: true } : {}),
      ...(c.response?.note ? { note: c.response.note } : {}),
      ...(c.response?.status === 'Adjustment requested' ? { request: { start: c.response.start, end: c.response.end } } : {}),
    }));
    out.push({
      id: `EP:${e.id}`,
      ref: e.id,
      source: 'episode',
      category: 'shoot',
      sub: e.category === 'B-Roll' ? 'Behind-the-scenes filming' : e.classification === 'time' ? 'Educational content filming' : 'Episode production',
      title: `${e.code} — ${e.title}`,
      episodeId: e.id,
      episodeCode: e.code,
      episodeTitle: e.title,
      topic: e.topic || undefined,
      description: e.objective || e.description,
      start: e.shown.start,
      end: e.shown.end,
      callTime: e.callTime,
      duration: e.duration,
      location: e.location,
      people,
      director: e.director,
      coordinator: e.team.find((t) => t.role === 'coordinator')?.name,
      notes: e.productionNotes,
      coordination: e.status === 'Completed' ? [] : e.readiness.awaiting,
      status: st.label,
      tone: st.tone,
      confirmed,
      pending: e.status !== 'Completed' && (!e.confirmed || (!hide && people.some((x) => x.status === 'PENDING CONFIRMATION' || x.status === 'UNAVAILABLE')) || e.status === 'For Review'),
      timeSensitive: e.classification === 'time',
      constructionRef: e.milestoneIds.map((id) => ms.get(id)?.name).filter(Boolean) as string[],
      history: e.history.map((h) => ({ at: h.at, ...(h.by ? { by: h.by } : {}), action: h.action, from: h.from, to: h.to })),
      photos: [],
      attachments: [],
    });
  });

  // 2. release targets (content deadline)
  p.episodes.forEach((e) => {
    if (!e.release) return;
    out.push({
      id: `REL:${e.id}`,
      ref: e.id,
      source: 'release',
      category: 'deadline',
      sub: 'Final content approval',
      title: `${e.code} — release target`,
      episodeId: e.id,
      episodeCode: e.code,
      episodeTitle: e.title,
      start: e.release,
      end: e.release,
      people: [],
      coordination: [],
      status: e.status === 'Completed' ? 'Filmed' : 'Target',
      tone: 'neutral',
      confirmed: false,
      pending: false,
      timeSensitive: false,
      history: [],
      photos: [],
      attachments: [],
    });
  });

  // 3. production events
  cal.events.forEach((ev) => {
    const confirmed = ev.status === 'Confirmed' || ev.status === 'Completed' || ev.status === 'Ongoing';
    const people: CCPerson[] = ev.characters
      .map((cid) => {
        const c = castById.get(cid);
        if (!c) return null;
        const r = resp.get(`${cid}__${ev.id}`);
        const a = r ? (r.status === 'Available' ? 'Available' : r.status === 'Unavailable' ? 'Unavailable' : 'Pending') : undefined;
        return {
          id: cid,
          name: c.name,
          ...(c.actor ? { actor: c.actor } : {}),
          status: talentStatus(a as any, confirmed),
          ...(hide ? { hidden: true } : {}),
          ...(r?.note ? { note: r.note } : {}),
          ...(r?.status === 'Adjustment requested' ? { request: { start: r.start, end: r.end } } : {}),
        } as CCPerson;
      })
      .filter((x): x is CCPerson => !!x);
    const ep = ev.episodeId ? p.episodes.find((x) => x.id === ev.episodeId) : undefined;
    out.push({
      id: `EV:${ev.id}`,
      ref: ev.id,
      source: 'event',
      category: ev.category,
      sub: ev.sub,
      title: ev.title,
      episodeId: ev.episodeId,
      episodeCode: ep?.code,
      episodeTitle: ep?.title,
      topic: ev.topic || ep?.topic || undefined,
      description: ev.description,
      start: ev.start,
      end: ev.end,
      startTime: ev.startTime,
      endTime: ev.endTime,
      callTime: ev.callTime,
      duration: ev.duration,
      location: ev.location,
      people,
      director: ev.director,
      coordinator: ev.coordinator,
      notes: ev.productionNotes,
      coordination: ev.coordination || [],
      status: ev.proposed ? 'Proposed' : ev.status,
      tone: ev.proposed ? 'warn' : EV_TONE[ev.status],
      confirmed,
      pending:
        ev.status !== 'Completed' &&
        ev.status !== 'Cancelled' &&
        (!!ev.proposed || ev.status === 'Scheduled' || ev.status === 'Rescheduled' || ev.status === 'Postponed' || (!hide && people.some((x) => x.status === 'PENDING CONFIRMATION' || x.status === 'UNAVAILABLE'))) &&
        ev.category !== 'announcement' &&
        ev.category !== 'deadline',
      timeSensitive: !!ep && ep.classification === 'time',
      update: ev.update,
      history: ev.history,
      photos: ev.photos,
      attachments: ev.attachments,
      internal: ev.internal,
      proposed: ev.proposed,
    });
  });

  // 4. blocked dates (talent availability)
  cal.responses
    .filter((r) => r.targetType === 'dates' && r.status === 'Unavailable' && isValidIso(r.start))
    .forEach((r) => {
      const c = castById.get(r.characterId);
      if (!c) return;
      out.push({
        id: `UN:${r.id}`,
        ref: r.id,
        source: 'unavailable',
        category: 'talent',
        sub: 'Talent scheduling',
        title: `${c.actor || c.name} unavailable`,
        description: r.note,
        start: r.start!,
        end: isValidIso(r.end) && r.end! >= r.start! ? r.end! : r.start!,
        people: [{ id: c.id, name: c.name, ...(c.actor ? { actor: c.actor } : {}), status: 'UNAVAILABLE', ...(r.note ? { note: r.note } : {}) }],
        coordination: [],
        status: 'Unavailable',
        tone: 'bad',
        confirmed: true,
        pending: false,
        timeSensitive: false,
        history: [],
        photos: [],
        attachments: [],
      });
    });

  if (hide) {
    // stakeholder copy: plain statuses, no coordination flags
    const released = new Set((p.edu || []).filter((e) => e.visibility === 'published').map((e) => e.id));
    out.forEach((i) => {
      const st = stakeholderStatus(i, p.today, !!i.episodeId && released.has(i.episodeId));
      i.status = st;
      i.tone = SH_TONE[st];
      i.pending = false;
      i.coordination = [];
      delete i.coordinator;
      delete i.notes;
      if (i.source === 'release') i.title = `${i.episodeCode} — expected publication`;
    });
  }
  return out.sort((a, b) => (a.start + (a.startTime || a.callTime || '99')).localeCompare(b.start + (b.startTime || b.callTime || '99')) || a.title.localeCompare(b.title));
}

export const itemOnDay = (i: Pick<CCItem, 'start' | 'end'>, d: string) => i.start <= d && d <= i.end;
export const itemInRange = (i: Pick<CCItem, 'start' | 'end'>, s: string, t: string) => i.start <= t && i.end >= s;
const active = (i: CCItem) => i.status !== 'Completed' && i.status !== 'Cancelled' && i.status !== 'Filmed' && i.status !== 'Published';

// ---------------------------------------------------------------------------
// Construction-related production alerts (construction is a background reference only)
// ---------------------------------------------------------------------------
export type OppStatus = 'NEW OPPORTUNITY' | 'FOR COORDINATION' | 'AWAITING CONFIRMATION' | 'READY FOR PRODUCTION' | 'COMPLETED' | 'MISSED OPPORTUNITY';
export type Urgency = 'CRITICAL' | 'HIGH' | 'NORMAL';

export interface Opportunity {
  id: string;
  episodeId: string;
  episode: string;
  topic: string;
  milestones: { name: string; start?: string; finish?: string; status: string; confirmed: boolean; delayed: boolean }[];
  /** Recommended filming window — derived from the construction reference; NOT a shoot date. */
  window?: { start: string; end: string; basis: string };
  scheduled?: { start: string; end: string; confirmed: boolean };
  characters: string[];
  director?: string;
  coordinator?: string;
  requirements: string[];
  urgency: Urgency;
  status: OppStatus;
}

export function opportunities(p: PortalProduction): Opportunity[] {
  const today = p.today;
  const ms = new Map(p.milestones.map((m) => [m.id, m]));
  const out: Opportunity[] = [];
  p.episodes
    .filter((e) => e.classification === 'time' && e.milestoneIds.length)
    .forEach((e) => {
      const linked = e.milestoneIds.map((id) => ms.get(id)).filter((m): m is PPMilestone => !!m);
      if (!linked.length) return;
      const open = linked.filter((m) => m.status !== 'Completed');
      const basis = (open.length ? open : linked).slice().sort((a, b) => (a.actualStart || a.start || '').localeCompare(b.actualStart || b.start || ''))[0];
      const ws = basis.actualStart || basis.start;
      const we = basis.actualFinish || basis.finish || ws;
      const window = ws ? { start: ws, end: we && we >= ws ? we : ws, basis: basis.name } : undefined;
      const sched = e.confirmed || e.target;
      const completed = e.status === 'Completed';
      const windowOver = !!window && window.end < today && linked.every((m) => m.status === 'Completed' || (m.actualFinish || m.finish || '') < today);
      const scheduledInWindow = !!sched && !!window && overlaps(sched.start, sched.end, window.start, window.end);
      const missed = !completed && windowOver && !(sched && sched.end >= today && scheduledInWindow);
      let status: OppStatus;
      if (completed) status = 'COMPLETED';
      else if (missed) status = 'MISSED OPPORTUNITY';
      else if (!sched) status = 'NEW OPPORTUNITY';
      else if (e.confirmed && e.readiness.ready && !e.moved.length) status = 'READY FOR PRODUCTION';
      else if (!e.confirmed || e.proposed || e.cast.some((c) => c.availability !== 'Available')) status = e.moved.length || e.light === 'orange' || e.light === 'red' ? 'FOR COORDINATION' : 'AWAITING CONFIRMATION';
      else status = 'FOR COORDINATION';
      const reqs: string[] = [];
      if (!completed) {
        if (!sched) reqs.push('Schedule the shoot within the recommended filming window');
        if (e.moved.length) reqs.push('Construction date changed — director to review the shoot date');
        if (basis.delayed) reqs.push('Construction activity delayed — agree an alternative window with the site team');
        if (!basis.confirmed) reqs.push('Construction date not yet confirmed by the site team');
        e.readiness.awaiting.forEach((a) => reqs.push(a === 'Construction milestone confirmation' ? 'Confirm the construction activity date with the site team' : `${a} pending`));
        if (!e.checklist.find((c) => c.id === 'siteAccess')?.done) reqs.push('Coordinate site access with the construction team');
      }
      const daysTo = window ? diffDays(today, window.start) : 999;
      let urgency: Urgency = 'NORMAL';
      if (!completed && !missed) {
        if (basis.delayed || e.moved.length || (daysTo <= 7 && status !== 'READY FOR PRODUCTION')) urgency = 'CRITICAL';
        else if (daysTo <= 21 && status !== 'READY FOR PRODUCTION') urgency = 'HIGH';
      }
      out.push({
        id: `OPP:${e.id}`,
        episodeId: e.id,
        episode: `${e.code} — ${e.title}`,
        topic: e.topic || e.title,
        milestones: linked.map((m) => ({ name: m.name, start: m.actualStart || m.start, finish: m.actualFinish || m.finish, status: m.delayed ? 'Delayed' : m.status, confirmed: m.confirmed, delayed: m.delayed })),
        window,
        ...(sched ? { scheduled: { start: sched.start, end: sched.end, confirmed: !!e.confirmed } } : {}),
        characters: e.cast.map((c) => (c.actor ? `${c.name} (${c.actor})` : c.name)),
        director: e.director,
        coordinator: e.team.find((t) => t.role === 'coordinator')?.name,
        requirements: [...new Set(reqs)],
        urgency,
        status,
      });
    });
  const rankU: Record<Urgency, number> = { CRITICAL: 0, HIGH: 1, NORMAL: 2 };
  const rankS: Record<OppStatus, number> = { 'NEW OPPORTUNITY': 0, 'FOR COORDINATION': 0, 'AWAITING CONFIRMATION': 0, 'READY FOR PRODUCTION': 1, 'MISSED OPPORTUNITY': 2, COMPLETED: 3 };
  return out.sort((a, b) => rankS[a.status] - rankS[b.status] || rankU[a.urgency] - rankU[b.urgency] || (a.window?.start || '9999').localeCompare(b.window?.start || '9999'));
}
export const openOpportunity = (o: Opportunity) => o.status !== 'COMPLETED' && o.status !== 'MISSED OPPORTUNITY';

// ---------------------------------------------------------------------------
// Overview, conflicts, filters
// ---------------------------------------------------------------------------
export function overview(items: CCItem[], opps: Opportunity[], today: string) {
  const upcoming = items.filter((i) => active(i) && i.end >= today);
  const shoots = upcoming.filter((i) => i.category === 'shoot');
  return {
    shoots: shoots.length,
    shootsConfirmed: shoots.filter((i) => i.confirmed).length,
    episodes: new Set(shoots.filter((i) => i.episodeId).map((i) => i.episodeId)).size,
    pending: upcoming.filter((i) => i.pending).length,
    timeSensitive: opps.filter(openOpportunity).length,
    /** Expected publication dates still ahead. */
    releases: items.filter((i) => i.source === 'release' && i.end >= today).length,
  };
}

export interface Conflict {
  character: string;
  actor?: string;
  a: CCItem;
  b: CCItem;
  confirmed: boolean;
}

const minutes = (t?: string) => (t && /^\d{1,2}:\d{2}/.test(t) ? Number(t.slice(0, 2).replace(':', '')) * 60 + Number(t.slice(-2)) : null);
function timesOverlap(a: CCItem, b: CCItem): boolean {
  if (a.start !== a.end || b.start !== b.end || a.start !== b.start) return true; // multi-day / different days: date overlap is enough
  const as = minutes(a.startTime || a.callTime);
  const bs = minutes(b.startTime || b.callTime);
  if (as === null || bs === null) return true;
  const ae = minutes(a.endTime) ?? as + 60;
  const be = minutes(b.endTime) ?? bs + 60;
  return as < be && bs < ae;
}

/** A character (actor) booked on two overlapping activities at different places. */
export function conflicts(items: CCItem[], today: string): Conflict[] {
  const pool = items.filter((i) => active(i) && i.end >= today && (i.category === 'shoot' || i.category === 'rehearsal' || i.category === 'meeting') && i.people.length);
  const out: Conflict[] = [];
  for (let x = 0; x < pool.length; x++)
    for (let y = x + 1; y < pool.length; y++) {
      const a = pool[x];
      const b = pool[y];
      if (!itemInRange(a, b.start, b.end) || !timesOverlap(a, b)) continue;
      if (a.episodeId && a.episodeId === b.episodeId) continue; // the same episode (shoot + its own rehearsal)
      if (samePlace(a.location, b.location)) continue;
      a.people.forEach((pa) => {
        const pb = b.people.find((q) => q.id === pa.id);
        if (!pb || pa.status === 'UNAVAILABLE' || pb.status === 'UNAVAILABLE') return;
        out.push({ character: pa.name, actor: pa.actor, a, b, confirmed: pa.status === 'CONFIRMED FOR SHOOT' && pb.status === 'CONFIRMED FOR SHOOT' });
      });
    }
  return out.sort((p, q) => Number(q.confirmed) - Number(p.confirmed) || p.a.start.localeCompare(q.a.start));
}

export interface Filters {
  q?: string;
  episode?: string;
  character?: string;
  actor?: string;
  director?: string;
  category?: string;
  status?: string;
  timeSensitive?: boolean;
  card?: 'shoots' | 'episodes' | 'pending' | 'time' | 'releases' | '';
  hidden?: Partial<Record<ProdCategory, boolean>>;
  mine?: Set<string>;
}

export function applyFilters(items: CCItem[], f: Filters, today: string): CCItem[] {
  const q = (f.q || '').trim().toLowerCase();
  return items.filter((i) => {
    if (f.hidden?.[i.category]) return false;
    if (f.episode && i.episodeId !== f.episode) return false;
    if (f.character && !i.people.some((p) => p.id === f.character)) return false;
    if (f.actor && !i.people.some((p) => p.actor === f.actor)) return false;
    if (f.director && i.director !== f.director) return false;
    if (f.category && i.category !== f.category) return false;
    if (f.status && i.status !== f.status) return false;
    if (f.timeSensitive && !i.timeSensitive) return false;
    if (f.mine && !i.people.some((p) => f.mine!.has(p.id))) return false;
    if (f.card === 'shoots' && !(i.category === 'shoot' && active(i) && i.end >= today)) return false;
    if (f.card === 'episodes' && !(i.category === 'shoot' && i.episodeId && active(i) && i.end >= today)) return false;
    if (f.card === 'pending' && !(i.pending && active(i) && i.end >= today)) return false;
    if (f.card === 'time' && !(i.timeSensitive && active(i))) return false;
    if (f.card === 'releases' && !(i.source === 'release' && i.end >= today)) return false;
    if (q) {
      const hay = [i.title, i.episodeCode, i.topic, i.description, i.location, i.director, i.coordinator, CATEGORY[i.category]?.label, i.sub, ...i.people.flatMap((p) => [p.name, p.actor])].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// ---------------------------------------------------------------------------
// Notifications (portal and internal) — derived from the current records
// ---------------------------------------------------------------------------
export type CCNoticeKind = 'published' | 'changed' | 'reminder' | 'confirm' | 'opportunity' | 'urgent' | 'cancelled' | 'announcement';
export const NOTICE_LABEL: Record<CCNoticeKind, string> = {
  published: 'New production schedule',
  changed: 'Shoot date changed',
  reminder: 'Upcoming shoot reminder',
  confirm: 'Talent confirmation pending',
  opportunity: 'Construction-related content opportunity',
  urgent: 'Urgent coordination',
  cancelled: 'Production cancelled',
  announcement: 'Production announcement',
};

export interface CCNotice {
  key: string;
  kind: CCNoticeKind;
  severity: 'critical' | 'warn' | 'info';
  title: string;
  detail: string;
  date?: string;
  itemId?: string;
  episodeId?: string;
}

/** "2027-01-23 – 2027-01-29" / "2027-01-23" / "2027-01-23 09:00" → readable dates. */
function pretty(s?: string): string {
  if (!s) return '';
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?: – (\d{4}-\d{2}-\d{2}))?(?: (\d{1,2}:\d{2}))?$/);
  if (!m) return s;
  return `${m[2] && m[2] !== m[1] ? fmtRange(m[1], m[2]) : fmtDate(m[1])}${m[3] ? ` ${m[3]}` : ''}`;
}
const span = (a: string, b: string) => (a === b ? fmtDate(a) : fmtRange(a, b));

export function notices(input: {
  items: CCItem[];
  opps: Opportunity[];
  reminderDays: number[];
  today: string;
  /** Talent: the characters they play — only their schedules. */
  mine?: Set<string>;
  /** Production team view: opportunities, conflicts and team-wide pending confirmations. */
  team?: boolean;
}): CCNotice[] {
  const { today } = input;
  const out: CCNotice[] = [];
  const mineOk = (i: CCItem) => !input.mine || i.people.some((p) => input.mine!.has(p.id));
  const recent = (at?: string, days = 7) => !!at && diffDays(at.slice(0, 10), today) >= 0 && diffDays(at.slice(0, 10), today) <= days;
  input.items.forEach((i) => {
    if (i.source === 'release' || i.source === 'unavailable') return;
    if (!mineOk(i)) return;
    // changes and cancellations (published events)
    if (i.update && recent(i.update.at)) {
      const k = i.update.kind;
      out.push({
        key: `cc:${k}:${i.id}:${i.update.at}`,
        kind: k === 'Added' ? 'published' : k === 'Cancelled' || k === 'Postponed' ? 'cancelled' : 'changed',
        severity: k === 'Cancelled' ? 'warn' : 'info',
        title: `${k === 'Added' ? 'New' : k === 'Cancelled' ? 'Cancelled' : k === 'Postponed' ? 'Postponed' : 'Rescheduled'}: ${i.title}`,
        detail: `${span(i.start, i.end)}${i.update.previous?.start && k !== 'Added' ? ` (previously ${fmtDate(i.update.previous.start)})` : ''}`,
        date: i.start,
        itemId: i.id,
        episodeId: i.episodeId,
      });
    }
    // episode date changes / confirmations in the last 7 days
    const h = i.source === 'episode' ? i.history.find((x) => recent(x.at) && /confirmed|revised|batch/i.test(`${x.action} ${x.from || ''}`)) : undefined;
    if (h)
      out.push({
        key: `cc:ep:${i.id}:${h.at}`,
        kind: /confirmed/i.test(h.action) ? 'published' : 'changed',
        severity: 'info',
        title: `${/confirmed/i.test(h.action) ? 'Shoot confirmed' : 'Shoot date changed'}: ${i.title}`,
        detail: h.from && h.from !== h.to ? `${pretty(h.from)} → ${pretty(h.to) || span(i.start, i.end)}` : pretty(h.to) || span(i.start, i.end),
        date: i.start,
        itemId: i.id,
        episodeId: i.episodeId,
      });
    if (!active(i) || i.end < today) return;
    // reminders (configured days before)
    if (i.category === 'shoot' || i.category === 'rehearsal' || i.category === 'meeting') {
      const d = diffDays(today, i.start);
      if (input.reminderDays.includes(d))
        out.push({
          key: `cc:rem:${i.id}:${i.start}:${d}`,
          kind: 'reminder',
          severity: d <= 1 ? 'warn' : 'info',
          title: `${d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days`}: ${i.title}`,
          detail: [i.callTime ? `Call time ${i.callTime}` : i.startTime ? `Starts ${i.startTime}` : '', i.location || '', i.confirmed ? 'Confirmed' : 'Not yet confirmed'].filter(Boolean).join(' · '),
          date: i.start,
          itemId: i.id,
          episodeId: i.episodeId,
        });
    }
    // talent confirmations (next 30 days)
    if (diffDays(today, i.start) <= 30) {
      // talent: only answers still pending; production team: pending and unavailable (needs a replacement or new date)
      const pend = i.people.filter((p) => (input.mine ? p.status === 'PENDING CONFIRMATION' && input.mine.has(p.id) : p.status === 'PENDING CONFIRMATION' || p.status === 'UNAVAILABLE'));
      if (pend.length && (input.mine || input.team))
        out.push({
          key: `cc:conf:${i.id}:${i.start}:${pend.map((p) => `${p.id}=${p.status}`).join(',')}`,
          kind: 'confirm',
          severity: pend.some((p) => p.status === 'UNAVAILABLE') ? 'critical' : 'warn',
          title: input.mine ? `Please confirm your availability: ${i.title}` : `Availability not confirmed: ${i.title}`,
          detail: pend.map((p) => `${p.actor ? `${p.actor} (${p.name})` : p.name} — ${p.status}`).join(', '),
          date: i.start,
          itemId: i.id,
          episodeId: i.episodeId,
        });
    }
    if (i.category === 'announcement' && diffDays(today, i.start) <= 14)
      out.push({ key: `cc:ann:${i.id}:${i.start}`, kind: 'announcement', severity: 'info', title: i.title, detail: i.description || '', date: i.start, itemId: i.id });
  });
  if (input.team) {
    input.opps
      .filter((o) => openOpportunity(o) && o.urgency !== 'NORMAL')
      .forEach((o) =>
        out.push({
          key: `cc:opp:${o.id}:${o.status}:${o.window?.start || ''}`,
          kind: 'opportunity',
          severity: o.urgency === 'CRITICAL' ? 'critical' : 'warn',
          title: `${o.urgency}: ${o.episode}`,
          detail: `${o.milestones.map((m) => m.name).join('; ')}${o.window ? ` · recommended window ${span(o.window.start, o.window.end)}` : ''} · ${o.status}`,
          date: o.window?.start,
          episodeId: o.episodeId,
        })
      );
    conflicts(input.items, today).forEach((c) =>
      out.push({
        key: `cc:clash:${c.a.id}:${c.b.id}:${c.character}`,
        kind: 'urgent',
        severity: c.confirmed ? 'critical' : 'warn',
        title: `Schedule conflict: ${c.actor || c.character}`,
        detail: `${c.a.title} (${fmtDate(c.a.start)}) and ${c.b.title} (${fmtDate(c.b.start)}) overlap at different locations`,
        date: c.a.start,
        itemId: c.a.id,
      })
    );
  }
  const rank = { critical: 0, warn: 1, info: 2 };
  const seen = new Set<string>();
  return out
    .filter((n) => (seen.has(n.key) ? false : (seen.add(n.key), true)))
    .sort((a, b) => rank[a.severity] - rank[b.severity] || (a.date || '9999').localeCompare(b.date || '9999'));
}

/** Talent: their own characters' upcoming schedules. */
export function mySchedule(items: CCItem[], mine: Set<string>, today: string): CCItem[] {
  return items.filter((i) => i.end >= today && i.status !== 'Cancelled' && i.people.some((p) => mine.has(p.id)) && i.source !== 'unavailable');
}

/** Months from the current one to the last scheduled item, at least 12 months ahead. */
export function planningMonths(items: CCItem[], today: string, ahead = 12): string[] {
  const first = [today.slice(0, 7), ...items.map((i) => i.start.slice(0, 7))].sort()[0];
  const lastItem = items.map((i) => i.end.slice(0, 7)).sort().pop() || today.slice(0, 7);
  const horizon = addDays(`${today.slice(0, 7)}-01`, ahead * 31).slice(0, 7);
  const last = lastItem > horizon ? lastItem : horizon;
  const out: string[] = [];
  let cur = first;
  while (cur <= last && out.length < 48) {
    out.push(cur);
    const [y, m] = cur.split('-').map(Number);
    cur = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  return out;
}

export type { PPEpisode };
