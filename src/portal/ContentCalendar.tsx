/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * CONVENGERS PRODUCTION & CONTENT CALENDAR — shared by the client portal (published copy)
 * and the internal app (live data). Production and content activities only; construction
 * milestones appear solely as Construction-Related Production Alerts.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Clock,
  Film,
  HardHat,
  MapPin,
  Paperclip,
  Plus,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  CC_SUBTITLE,
  CC_TITLE,
  DEFAULT_REMINDER_DAYS,
  NOTICE_LABEL,
  TALENT_TONE,
  applyFilters,
  calendarItems,
  itemInRange,
  itemOnDay,
  mySchedule,
  notices,
  openOpportunity,
  opportunities,
  overview,
  planningMonths,
  type CCEvent,
  type CCItem,
  type CCNotice,
  type CCPerson,
  type Filters,
  type Opportunity,
  type TalentStatus,
} from '../domain/contentCalendar.ts';
import { CATEGORY, PROD_CATEGORIES, fmtTime12, monthGrid } from '../domain/productionCalendar.ts';
import type { PortalProduction } from '../domain/productionAlignment.ts';
import type { AvailabilityResponse, ProdCategory } from '../types/index.ts';
import { addDays, fmtDate, fmtRange, isValidIso, monthRange, todayIso, weekRange } from '../domain/dates.ts';
import { SecureImg } from '../drive/SecureMedia.tsx';
import { openDriveFile } from '../drive/driveClient.ts';
import { useIsPhone } from '../pwa/pwa.ts';
import '../command/prodCalendar.css';
import './contentCalendar.css';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const VIEW_KEY = 'convengers_cc_view';
type View = 'month' | 'week' | 'agenda';

export interface CCViewer {
  mode: 'internal' | 'portal' | 'guest';
  /** Production admin / director: confirm, edit, reschedule, cancel. */
  canManage?: boolean;
  /** Production team: record availability, propose. */
  canStaff?: boolean;
  /** Talent: the characters they play. */
  myCharacters?: { id: string; name: string; actor?: string }[];
  myAnswers?: AvailabilityResponse[];
}
export interface CCActions {
  onNew?: () => void;
  onEdit?: (i: CCItem) => void;
  onConfirm?: (i: CCItem) => Promise<void>;
  onCancel?: (i: CCItem) => Promise<void>;
  onReschedule?: (i: CCItem, r: { start: string; end: string }) => Promise<void>;
  /** item null = blocked dates (range required). */
  onAvailability?: (i: CCItem | null, characterId: string, status: AvailabilityResponse['status'], note?: string, range?: { start: string; end: string }) => Promise<void>;
  onViewEpisode?: (i: { episodeId?: string }) => void;
}

const when = (i: Pick<CCItem, 'start' | 'end'>) => (i.start === i.end ? fmtDate(i.start) : fmtRange(i.start, i.end));
const timeText = (i: CCItem) =>
  i.startTime ? `${fmtTime12(i.startTime)}${i.endTime ? ` – ${fmtTime12(i.endTime)}` : ''}` : i.callTime ? `Call time ${fmtTime12(i.callTime)}` : 'All day';
const monthName = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;

export const CatTag: React.FC<{ c: ProdCategory; sub?: string }> = ({ c, sub }) => (
  <span className="pc-cat" style={{ ['--c' as any]: CATEGORY[c]?.color || '#666' }}>
    {sub || CATEGORY[c]?.short || c}
  </span>
);
const StatusTag: React.FC<{ i: Pick<CCItem, 'status' | 'tone'> }> = ({ i }) => <span className={`pc-st ${i.tone}`}>{i.status}</span>;
const TalentTag: React.FC<{ s: TalentStatus; hidden?: boolean }> = ({ s, hidden }) => (hidden ? null : <span className={`cc-ts ${TALENT_TONE[s]}`}>{s}</span>);

/** Public (signed-out) view: published events only, production categories, no people. */
export function guestProduction(events: CCEvent[]): PortalProduction {
  const today = todayIso();
  return { asOf: new Date().toISOString(), today, episodes: [], milestones: [], characters: [], alerts: [], calendar: { events, cast: [], responses: [], reminderDays: DEFAULT_REMINDER_DAYS } };
}

// ===========================================================================
export const ContentCalendar: React.FC<{ data: PortalProduction; viewer: CCViewer; actions?: CCActions; note?: React.ReactNode; signInHint?: React.ReactNode }> = ({
  data,
  viewer,
  actions = {},
  note,
  signInHint,
}) => {
  const today = data.today < todayIso() ? todayIso() : data.today;
  const isPhone = useIsPhone();
  const mine = useMemo(() => (viewer.myCharacters?.length ? new Set(viewer.myCharacters.map((c) => c.id)) : undefined), [viewer.myCharacters]);
  const items = useMemo(() => withMyAnswers(calendarItems(data), viewer), [data, viewer]);
  const opps = useMemo(() => (viewer.mode === 'guest' ? [] : opportunities({ ...data, today })), [data, viewer.mode, today]);
  const ov = useMemo(() => overview(items, opps, today), [items, opps, today]);
  const team = viewer.mode === 'internal' && (viewer.canStaff || viewer.canManage);
  /** Stakeholder copy: plain statuses, no coordination panels. */
  const stakeholder = !!data.availabilityHidden && viewer.mode !== 'internal';
  const notes = useMemo(
    () => notices({ items, opps, reminderDays: data.calendar?.reminderDays || DEFAULT_REMINDER_DAYS, today, mine, team }),
    [items, opps, data.calendar?.reminderDays, today, mine, team]
  );
  const months = useMemo(() => planningMonths(items, today), [items, today]);
  const [f, setF] = useState<Filters>({ card: '' });
  const [anchor, setAnchor] = useState(`${today.slice(0, 7)}-01`);
  const [view, setView] = useState<View>(() => {
    try {
      return (localStorage.getItem(VIEW_KEY) as View) || (isPhone ? 'agenda' : 'month');
    } catch {
      return isPhone ? 'agenda' : 'month';
    }
  });
  const [open, setOpen] = useState<CCItem | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  useEffect(() => {
    if (open) setOpen(items.find((i) => i.id === open.id) || null);
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps
  const changeView = (v: View) => {
    // the week view opens on the current week when the current month is shown
    if (v === 'week' && anchor.slice(0, 7) === today.slice(0, 7)) setAnchor(today);
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // per-device convenience only
    }
  };
  const list = useMemo(() => applyFilters(items, f, today), [items, f, today]);
  const step = (n: number) => {
    if (view === 'week') setAnchor(addDays(weekRange(anchor).start, 7 * n));
    else {
      const [y, m] = anchor.split('-').map(Number);
      const d = new Date(y, m - 1 + n, 1);
      setAnchor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`);
    }
  };
  const years = [...new Set(months.map((m) => m.slice(0, 4)))];
  const [y, m] = anchor.split('-');
  const setCard = (c: Filters['card']) => {
    setF((x) => ({ ...x, card: x.card === c ? '' : c }));
    document.getElementById('cc-cal')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const opts = useMemo(() => {
    const eps = new Map<string, string>();
    const chars = new Map<string, string>();
    const actors = new Set<string>();
    const dirs = new Set<string>();
    const sts = new Set<string>();
    items.forEach((i) => {
      if (i.episodeId && i.episodeCode) eps.set(i.episodeId, `${i.episodeCode}${i.episodeTitle ? ` — ${i.episodeTitle}` : ''}`);
      i.people.forEach((p) => {
        chars.set(p.id, p.name);
        if (p.actor) actors.add(p.actor);
      });
      if (i.director) dirs.add(i.director);
      sts.add(i.status);
    });
    return { eps: [...eps].sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true })), chars: [...chars].sort((a, b) => a[1].localeCompare(b[1])), actors: [...actors].sort(), dirs: [...dirs].sort(), sts: [...sts].sort() };
  }, [items]);
  const activeFilters = !!(f.q || f.episode || f.character || f.actor || f.director || f.category || f.status || f.timeSensitive || f.card || f.mine);

  return (
    <div className="cc">
      <header className="cc-head">
        <div>
          <h1 className="cc-title">{CC_TITLE}</h1>
          <p className="cc-sub">{CC_SUBTITLE}</p>
          {note && <p className="cc-note">{note}</p>}
        </div>
        {actions.onNew && (
          <button type="button" className="cc-btn primary" onClick={actions.onNew}>
            <Plus size={16} aria-hidden /> {viewer.canManage ? 'New Production Event' : 'Propose Event'}
          </button>
        )}
      </header>

      {signInHint}

      <NoticePanel notes={notes} onOpen={(n) => setOpen(items.find((i) => i.id === n.itemId) || null)} />

      {mine && <MySchedule items={items} mine={mine} viewer={viewer} actions={actions} today={today} onOpen={setOpen} />}

      <section className="cc-cards" aria-label="Production overview">
        <OvCard on={f.card === 'shoots'} icon={<Clapperboard size={18} />} label="Upcoming Shoots" value={ov.shoots} sub={`${ov.shootsConfirmed} confirmed`} onClick={() => setCard('shoots')} />
        <OvCard on={f.card === 'episodes'} icon={<Film size={18} />} label="Upcoming Episodes" value={ov.episodes} sub="scheduled for production" onClick={() => setCard('episodes')} />
        {stakeholder ? (
          <OvCard on={f.card === 'releases'} icon={<CalendarCheck size={18} />} label="Expected Publications" value={ov.releases} sub="upcoming release dates" onClick={() => setCard('releases')} />
        ) : (
          <OvCard on={f.card === 'pending'} icon={<UserCheck size={18} />} label="Pending Coordination" value={ov.pending} sub="need confirmation" tone={ov.pending ? 'warn' : ''} onClick={() => setCard('pending')} />
        )}
        <OvCard on={f.card === 'time'} icon={<HardHat size={18} />} label="Time-Sensitive Content" value={ov.timeSensitive} sub="construction coordination" tone={ov.timeSensitive ? 'accent' : ''} onClick={() => setCard('time')} />
      </section>

      {stakeholder ? (
        <LatestUpdates items={items} today={today} onOpen={setOpen} />
      ) : (
        viewer.mode !== 'guest' && <AlertsPanel opps={opps} items={items} onOpenItem={setOpen} onViewEpisode={actions.onViewEpisode} today={today} />
      )}

      <section id="cc-cal" className="cc-card cc-calcard" aria-label="Production calendar">
        <div className="cc-toolbar">
          <div className="cc-period">
            <button type="button" className="pc-ib" aria-label="Previous" onClick={() => step(-1)}>
              <ChevronLeft size={18} />
            </button>
            <select className="cc-big-sel" aria-label="Month" value={m} onChange={(e) => setAnchor(`${y}-${e.target.value}-01`)}>
              {MONTHS.map((n, i) => (
                <option key={n} value={String(i + 1).padStart(2, '0')}>
                  {n}
                </option>
              ))}
            </select>
            <select className="cc-big-sel" aria-label="Year" value={y} onChange={(e) => setAnchor(`${e.target.value}-${m}-01`)}>
              {years.map((yy) => (
                <option key={yy}>{yy}</option>
              ))}
            </select>
            <button type="button" className="pc-ib" aria-label="Next" onClick={() => step(1)}>
              <ChevronRight size={18} />
            </button>
            <button type="button" className="pc-today" onClick={() => setAnchor(view === 'week' ? today : `${today.slice(0, 7)}-01`)}>
              Today
            </button>
          </div>
          <div className="pc-views" role="tablist" aria-label="Calendar view">
            {(
              [
                ['month', 'Month'],
                ['week', 'Week'],
                ['agenda', 'Agenda'],
              ] as [View, string][]
            ).map(([v, l]) => (
              <button key={v} type="button" role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => changeView(v)}>
                {l}
              </button>
            ))}
          </div>
        </div>

        <div className="cc-searchrow">
          <label className="cc-search">
            <Search size={16} aria-hidden />
            <input type="search" placeholder="Search episodes, characters, actors, activities…" aria-label="Search" value={f.q || ''} onChange={(e) => setF({ ...f, q: e.target.value })} />
          </label>
          <button type="button" className={`cc-btn ${showFilters ? 'on' : ''}`} onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters}>
            Filters{activeFilters ? ' •' : ''}
          </button>
          {mine && (
            <label className="cc-chk">
              <input type="checkbox" checked={!!f.mine} onChange={(e) => setF({ ...f, mine: e.target.checked ? mine : undefined })} /> My schedule only
            </label>
          )}
        </div>
        {showFilters && (
          <div className="cc-filters">
            <select aria-label="Episode" value={f.episode || ''} onChange={(e) => setF({ ...f, episode: e.target.value || undefined })}>
              <option value="">All episodes</option>
              {opts.eps.map(([id, l]) => (
                <option key={id} value={id}>
                  {l}
                </option>
              ))}
            </select>
            <select aria-label="Character" value={f.character || ''} onChange={(e) => setF({ ...f, character: e.target.value || undefined })}>
              <option value="">All characters</option>
              {opts.chars.map(([id, l]) => (
                <option key={id} value={id}>
                  {l}
                </option>
              ))}
            </select>
            <select aria-label="Actor / actress" value={f.actor || ''} onChange={(e) => setF({ ...f, actor: e.target.value || undefined })}>
              <option value="">All actors / actresses</option>
              {opts.actors.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
            <select aria-label="Director" value={f.director || ''} onChange={(e) => setF({ ...f, director: e.target.value || undefined })}>
              <option value="">All directors</option>
              {opts.dirs.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
            <select aria-label="Category" value={f.category || ''} onChange={(e) => setF({ ...f, category: e.target.value || undefined })}>
              <option value="">All categories</option>
              {PROD_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <select aria-label="Status" value={f.status || ''} onChange={(e) => setF({ ...f, status: e.target.value || undefined })}>
              <option value="">All statuses</option>
              {opts.sts.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
            <label className="cc-chk">
              <input type="checkbox" checked={!!f.timeSensitive} onChange={(e) => setF({ ...f, timeSensitive: e.target.checked })} /> Time-sensitive content
            </label>
            {activeFilters && (
              <button type="button" className="cc-btn sm ghost" onClick={() => setF({ card: '' })}>
                Clear filters
              </button>
            )}
          </div>
        )}
        <div className="cc-legend" role="group" aria-label="Categories">
          {PROD_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={!f.hidden?.[c.id]}
              className={f.hidden?.[c.id] ? 'off' : ''}
              style={{ ['--c' as any]: c.color }}
              onClick={() => setF({ ...f, hidden: { ...(f.hidden || {}), [c.id]: !f.hidden?.[c.id] } })}
            >
              <i /> {c.label}
            </button>
          ))}
        </div>
        {f.card && (
          <p className="cc-filter-note">
            Showing: <b>{{ shoots: 'upcoming shoots', episodes: 'upcoming episode shoots', pending: 'schedules needing confirmation or coordination', releases: 'expected publication dates', time: 'time-sensitive educational content' }[f.card]}</b> ·{' '}
            <button type="button" className="pc-link" onClick={() => setF({ ...f, card: '' })}>
              show everything
            </button>
          </p>
        )}

        {view === 'month' && <MonthView anchor={anchor} today={today} list={list} onOpen={setOpen} />}
        {view === 'week' && <WeekView anchor={anchor} today={today} list={list} onOpen={setOpen} />}
        {view === 'agenda' && <AgendaView from={anchor < `${today.slice(0, 7)}-01` ? anchor : anchor.slice(0, 7) === today.slice(0, 7) ? today : anchor} list={list} onOpen={setOpen} today={today} />}
        {items.length === 0 && <p className="pc-empty">No production activities have been scheduled yet.</p>}
      </section>

      {open && <DetailPanel i={open} items={items} viewer={viewer} actions={actions} onClose={() => setOpen(null)} today={today} />}
    </div>
  );
};

/** Talent's own answers apply immediately, even before the published copy is refreshed. */
function withMyAnswers(items: CCItem[], viewer: CCViewer): CCItem[] {
  const answers = viewer.myAnswers || [];
  if (!answers.length) return items;
  const byId = new Map(answers.map((a) => [a.id, a]));
  const out = items.map((i) => {
    if (!i.people.length || i.source === 'unavailable') return i;
    let changed = false;
    const people = i.people.map((p) => {
      const a = byId.get(`${p.id}__${i.ref}`);
      if (!a) return p;
      changed = true;
      const status: TalentStatus = a.status === 'Available' ? (i.confirmed && i.category === 'shoot' ? 'CONFIRMED FOR SHOOT' : 'AVAILABLE') : a.status === 'Unavailable' ? 'UNAVAILABLE' : 'PENDING CONFIRMATION';
      return { ...p, status, hidden: false, ...(a.note ? { note: a.note } : {}), ...(a.status === 'Adjustment requested' ? { request: { start: a.start, end: a.end } } : {}) };
    });
    return changed ? { ...i, people } : i;
  });
  const have = new Set(out.map((i) => i.ref));
  answers
    .filter((a) => a.targetType === 'dates' && a.status === 'Unavailable' && isValidIso(a.start) && !have.has(a.id))
    .forEach((a) => {
      const c = viewer.myCharacters?.find((x) => x.id === a.characterId);
      out.push({
        id: `UN:${a.id}`,
        ref: a.id,
        source: 'unavailable',
        category: 'talent',
        sub: 'Talent scheduling',
        title: `${c?.actor || c?.name || 'Talent'} unavailable`,
        description: a.note,
        start: a.start!,
        end: isValidIso(a.end) && a.end! >= a.start! ? a.end! : a.start!,
        people: c ? [{ id: c.id, name: c.name, ...(c.actor ? { actor: c.actor } : {}), status: 'UNAVAILABLE' }] : [],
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
  return out;
}

const OvCard: React.FC<{ on: boolean; icon: React.ReactNode; label: string; value: number; sub: string; tone?: string; onClick: () => void }> = ({ on, icon, label, value, sub, tone, onClick }) => (
  <button type="button" className={`cc-ov ${on ? 'on' : ''} ${tone || ''}`} onClick={onClick} aria-pressed={on}>
    <span className="cc-ov-i" aria-hidden>
      {icon}
    </span>
    <span className="cc-ov-l">{label}</span>
    <b className="cc-ov-v">{value}</b>
    <span className="cc-ov-s">{sub}</span>
  </button>
);

// ---------------------------------------------------------------------------
const NoticePanel: React.FC<{ notes: CCNotice[]; onOpen: (n: CCNotice) => void }> = ({ notes, onOpen }) => {
  const [all, setAll] = useState(false);
  if (!notes.length) return null;
  const shown = all ? notes : notes.slice(0, 4);
  return (
    <section className="cc-notices" aria-label="Production notifications">
      <h2>
        <Bell size={17} aria-hidden /> Notifications <span className="cc-count">{notes.length}</span>
      </h2>
      <ul>
        {shown.map((n) => (
          <li key={n.key} className={n.severity}>
            <button type="button" onClick={() => onOpen(n)} disabled={!n.itemId}>
              <span className="cc-n-k">{NOTICE_LABEL[n.kind]}</span>
              <b>{n.title}</b>
              {n.detail && <span className="cc-n-d">{n.detail}</span>}
            </button>
          </li>
        ))}
      </ul>
      {notes.length > 4 && (
        <button type="button" className="cc-btn sm ghost" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${notes.length}`}
        </button>
      )}
    </section>
  );
};

// ---------------------------------------------------------------------------
/** Stakeholder copy: latest production updates (schedule changes, completed and published content) — no coordination details. */
const LatestUpdates: React.FC<{ items: CCItem[]; today: string; onOpen: (i: CCItem) => void }> = ({ items, today, onOpen }) => {
  const since = addDays(today, -30);
  const rows = items
    .flatMap((i) => {
      const out: { i: CCItem; at: string; label: string }[] = [];
      if (i.update && i.update.kind !== 'Added' && i.update.at.slice(0, 10) >= since) out.push({ i, at: i.update.at.slice(0, 10), label: i.update.kind === 'Updated' ? 'Schedule updated' : i.update.kind });
      else if (i.update?.kind === 'Added' && i.update.at.slice(0, 10) >= since) out.push({ i, at: i.update.at.slice(0, 10), label: 'Newly scheduled' });
      if ((i.status === 'Completed' || i.status === 'Published') && i.source !== 'release' && i.end >= since && i.end <= today) out.push({ i, at: i.end, label: i.status === 'Published' ? 'Published' : 'Filming completed' });
      if (i.status === 'Published' && i.source === 'release' && i.end >= since && i.end <= today) out.push({ i, at: i.end, label: 'Published' });
      return out;
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 6);
  return (
    <section className="cc-card" aria-label="Latest production updates">
      <div className="cc-sec-h">
        <h2>
          <Bell size={18} aria-hidden /> Latest production updates
        </h2>
      </div>
      {rows.length ? (
        <ul className="cc-upd-list">
          {rows.map(({ i, at, label }) => (
            <li key={`${i.id}:${label}`}>
              <span className={`pc-st ${i.tone}`}>{label}</span>
              <button type="button" className="pc-link" onClick={() => onOpen(i)}>
                {i.title}
              </button>
              <span className="cc-dim">{fmtDate(at)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pc-empty">No production updates in the last 30 days.</p>
      )}
    </section>
  );
};

// ---------------------------------------------------------------------------
const AlertsPanel: React.FC<{ opps: Opportunity[]; items: CCItem[]; onOpenItem: (i: CCItem) => void; onViewEpisode?: (i: { episodeId?: string }) => void; today: string }> = ({
  opps,
  items,
  onOpenItem,
  onViewEpisode,
}) => {
  const [showAll, setShowAll] = useState(false);
  const [more, setMore] = useState(false);
  const list = showAll ? opps : opps.filter(openOpportunity);
  const shown = more ? list : list.slice(0, 6);
  return (
    <section className="cc-card cc-alerts" aria-label="Construction-related production alerts">
      <div className="cc-sec-h">
        <h2>
          <AlertTriangle size={18} aria-hidden /> CONSTRUCTION-RELATED PRODUCTION ALERTS
        </h2>
        <label className="cc-chk">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Include completed and missed
        </label>
      </div>
      <p className="cc-dim cc-sec-note">
        Construction activities are not shown on this calendar. These alerts identify educational content that depends on them. Construction dates are reference dates only — the production team
        confirms the actual shoot.
      </p>
      {shown.length ? (
        <div className="cc-opps">
          {shown.map((o) => {
            const item = items.find((i) => i.source === 'episode' && i.episodeId === o.episodeId);
            return (
              <article key={o.id} className={`cc-opp ${o.urgency.toLowerCase()}`}>
                <div className="cc-opp-h">
                  <span className={`cc-urg ${o.urgency.toLowerCase()}`}>{o.urgency}</span>
                  <span className={`cc-ost s-${o.status.replace(/\s+/g, '-').toLowerCase()}`}>{o.status}</span>
                </div>
                <h3>{o.topic}</h3>
                <p className="cc-opp-ep">{o.episode}</p>
                <dl>
                  <dt>Construction reference</dt>
                  <dd>
                    {o.milestones.map((m) => (
                      <span key={m.name} className={m.delayed ? 'late' : ''}>
                        {m.name} · {m.start ? fmtRange(m.start, m.finish) : 'date not set'} · {m.status}
                        {!m.confirmed && m.status !== 'Completed' ? ' · projected' : ''}
                      </span>
                    ))}
                  </dd>
                  <dt>Recommended filming window</dt>
                  <dd>{o.window ? `${when(o.window)} — during "${o.window.basis}"` : 'Awaiting construction dates'}</dd>
                  <dt>Production schedule</dt>
                  <dd>{o.scheduled ? `${when(o.scheduled)} · ${o.scheduled.confirmed ? 'confirmed' : 'not yet confirmed'}` : 'Not yet scheduled'}</dd>
                  <dt>Characters / actors</dt>
                  <dd>{o.characters.length ? o.characters.join(', ') : 'Not yet assigned'}</dd>
                  <dt>Director · coordinator</dt>
                  <dd>
                    {o.director || 'Not assigned'} · {o.coordinator || 'No coordinator yet'}
                  </dd>
                </dl>
                {o.requirements.length > 0 && (
                  <ul className="cc-reqs">
                    {o.requirements.slice(0, 4).map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                    {o.requirements.length > 4 && <li className="cc-dim">+{o.requirements.length - 4} more</li>}
                  </ul>
                )}
                <div className="cc-opp-a">
                  {item && (
                    <button type="button" className="cc-btn sm" onClick={() => onOpenItem(item)}>
                      Open shoot
                    </button>
                  )}
                  {onViewEpisode && (
                    <button type="button" className="cc-btn sm ghost" onClick={() => onViewEpisode({ episodeId: o.episodeId })}>
                      Coordinate episode
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="pc-empty">No construction-related content opportunities need coordination.</p>
      )}
      {list.length > 6 && (
        <button type="button" className="cc-btn sm ghost" onClick={() => setMore(!more)}>
          {more ? 'Show fewer' : `Show all ${list.length} alerts`}
        </button>
      )}
    </section>
  );
};

// ---------------------------------------------------------------------------
const Chip: React.FC<{ i: CCItem; onOpen: (i: CCItem) => void }> = ({ i, onOpen }) => (
  <button
    type="button"
    className={`cc-chip ${i.status === 'Cancelled' ? 'x' : ''} ${i.proposed ? 'prop' : ''}`}
    style={{ ['--c' as any]: CATEGORY[i.category]?.color }}
    onClick={() => onOpen(i)}
    title={`${i.title}\n${CATEGORY[i.category]?.label} · ${i.status}${i.people.length ? `\n${i.people.length} character${i.people.length === 1 ? '' : 's'}` : ''}`}
  >
    <span className="cc-chip-t">{i.title}</span>
    {i.people.length > 0 && (
      <span className="cc-chip-p" aria-label={`${i.people.length} characters`}>
        <Users size={10} aria-hidden />
        {i.people.length}
      </span>
    )}
  </button>
);

const MonthView: React.FC<{ anchor: string; today: string; list: CCItem[]; onOpen: (i: CCItem) => void }> = ({ anchor, today, list, onOpen }) => {
  const weeks = monthGrid(anchor);
  const r = monthRange(anchor);
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => setDay(null), [anchor]);
  const dayList = day ? list.filter((i) => itemOnDay(i, day)) : [];
  return (
    <>
      <div className="pc-month cc-month" role="grid" aria-label={monthName(anchor)}>
        {DOW.map((d) => (
          <div key={d} className="pc-dow" role="columnheader">
            {d}
          </div>
        ))}
        {weeks.flat().map((d) => {
          const evs = list.filter((i) => itemOnDay(i, d));
          const out = d < r.start || d > r.end;
          return (
            <div key={d} role="gridcell" className={`pc-day ${out ? 'out' : ''} ${d === today ? 'today' : ''} ${day === d ? 'sel' : ''}`}>
              <button type="button" className="pc-dn" aria-label={`${fmtDate(d)}: ${evs.length} ${evs.length === 1 ? 'activity' : 'activities'}`} onClick={() => setDay(day === d ? null : d)}>
                {Number(d.slice(8))}
              </button>
              <div className="pc-evs">
                {evs.slice(0, 3).map((i) => (
                  <Chip key={i.id} i={i} onOpen={onOpen} />
                ))}
                {evs.length > 3 && (
                  <button type="button" className="pc-more" onClick={() => setDay(d)}>
                    +{evs.length - 3} more
                  </button>
                )}
              </div>
              {evs.length > 0 && (
                <span className="pc-dots" aria-hidden>
                  {evs.slice(0, 4).map((i) => (
                    <i key={i.id} style={{ background: CATEGORY[i.category]?.color }} />
                  ))}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {day && (
        <div className="pc-dayl">
          <h3>{new Date(`${day}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</h3>
          {dayList.length ? (
            <div className="cc-cards-l">
              {dayList.map((i) => (
                <ItemCard key={i.id} i={i} onOpen={onOpen} />
              ))}
            </div>
          ) : (
            <p className="pc-empty">Nothing scheduled.</p>
          )}
        </div>
      )}
    </>
  );
};

const minutesOf = (t?: string) => (t && /^\d{1,2}:\d{2}/.test(t) ? Number(t.split(':')[0]) * 60 + Number(t.split(':')[1].slice(0, 2)) : null);
function overlapIds(day: CCItem[]): Set<string> {
  const out = new Set<string>();
  const timed = day.filter((i) => minutesOf(i.startTime || i.callTime) !== null && i.source !== 'release');
  for (let a = 0; a < timed.length; a++)
    for (let b = a + 1; b < timed.length; b++) {
      const as = minutesOf(timed[a].startTime || timed[a].callTime)!;
      const bs = minutesOf(timed[b].startTime || timed[b].callTime)!;
      const ae = minutesOf(timed[a].endTime) ?? as + 60;
      const be = minutesOf(timed[b].endTime) ?? bs + 60;
      if (as < be && bs < ae) {
        out.add(timed[a].id);
        out.add(timed[b].id);
      }
    }
  return out;
}

const WeekView: React.FC<{ anchor: string; today: string; list: CCItem[]; onOpen: (i: CCItem) => void }> = ({ anchor, today, list, onOpen }) => {
  const w = weekRange(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(w.start, i));
  return (
    <>
      <p className="cc-weekt">{fmtRange(w.start, w.end)}</p>
      <div className="cc-week">
        {days.map((d) => {
          const evs = list.filter((i) => itemOnDay(i, d)).sort((a, b) => (a.startTime || a.callTime || '99').localeCompare(b.startTime || b.callTime || '99'));
          const ov = overlapIds(evs);
          return (
            <div key={d} className={`cc-wd ${d === today ? 'today' : ''}`}>
              <h4>
                {DOW[(new Date(`${d}T00:00:00`).getDay() + 6) % 7]} <b>{Number(d.slice(8))}</b>
              </h4>
              {evs.map((i) => (
                <button key={i.id} type="button" className={`cc-wcard ${ov.has(i.id) ? 'overlap' : ''}`} style={{ ['--c' as any]: CATEGORY[i.category]?.color }} onClick={() => onOpen(i)}>
                  <span className="cc-w-time">
                    <Clock size={11} aria-hidden /> {timeText(i)}
                  </span>
                  <b>{i.title}</b>
                  {i.people.length > 0 && (
                    <span className="cc-w-people">
                      {i.people.slice(0, 4).map((p) => (
                        <span key={p.id} className={`cc-pp ${p.hidden ? '' : TALENT_TONE[p.status]}`} title={`${p.actor ? `${p.actor} as ` : ''}${p.name}${p.hidden ? '' : ` — ${p.status}`}`}>
                          {p.name}
                        </span>
                      ))}
                      {i.people.length > 4 && <span className="cc-pp">+{i.people.length - 4}</span>}
                    </span>
                  )}
                  {ov.has(i.id) && <span className="cc-overlap">Overlapping schedule</span>}
                </button>
              ))}
              {!evs.length && <span className="cc-none">—</span>}
            </div>
          );
        })}
      </div>
    </>
  );
};

const AgendaView: React.FC<{ from: string; list: CCItem[]; onOpen: (i: CCItem) => void; today: string }> = ({ from, list, onOpen, today }) => {
  const [n, setN] = useState(40);
  const upcoming = list.filter((i) => i.end >= from).sort((a, b) => (a.start < from ? from : a.start).localeCompare(b.start < from ? from : b.start) || (a.startTime || '99').localeCompare(b.startTime || '99'));
  const shown = upcoming.slice(0, n);
  const groups: [string, CCItem[]][] = [];
  shown.forEach((i) => {
    const d = i.start < from ? from : i.start;
    const g = groups.find((x) => x[0] === d);
    if (g) g[1].push(i);
    else groups.push([d, [i]]);
  });
  if (!groups.length) return <p className="pc-empty">No upcoming production activities from {fmtDate(from)}.</p>;
  return (
    <div className="cc-agenda">
      {groups.map(([d, evs]) => (
        <section key={d} className="cc-ag-day">
          <h3 className={d === today ? 'today' : ''}>
            <span className="cc-ag-dn">{Number(d.slice(8))}</span>
            <span>
              {new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' })}
              <small>{new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</small>
            </span>
            {d === today && <em>Today</em>}
          </h3>
          <div className="cc-cards-l">
            {evs.map((i) => (
              <ItemCard key={i.id} i={i} onOpen={onOpen} full />
            ))}
          </div>
        </section>
      ))}
      {upcoming.length > n && (
        <button type="button" className="cc-btn" onClick={() => setN(n + 40)}>
          Show more ({upcoming.length - n} remaining)
        </button>
      )}
    </div>
  );
};

/** Event card: title, category, time, description, participants, location, status. */
export const ItemCard: React.FC<{ i: CCItem; onOpen: (i: CCItem) => void; full?: boolean }> = ({ i, onOpen, full }) => (
  <button type="button" className={`cc-icard ${i.status === 'Cancelled' ? 'x' : ''}`} style={{ ['--c' as any]: CATEGORY[i.category]?.color }} onClick={() => onOpen(i)}>
    <span className="cc-ic-top">
      <CatTag c={i.category} sub={i.sub} />
      <StatusTag i={i} />
      {i.timeSensitive && (
        <span className="cc-ts-flag" title="Depends on construction progress">
          <HardHat size={11} aria-hidden /> Time-sensitive
        </span>
      )}
      {i.update && <span className={`pc-upd ${i.update.kind.toLowerCase()}`}>{i.update.kind}</span>}
    </span>
    <b className="cc-ic-t">{i.title}</b>
    <span className="cc-ic-r">
      <Clock size={12} aria-hidden /> {when(i)} · {timeText(i)}
      {i.duration ? ` · ${i.duration}` : ''}
    </span>
    {i.location && (
      <span className="cc-ic-r">
        <MapPin size={12} aria-hidden /> {i.location}
      </span>
    )}
    {full && i.description && <span className="cc-ic-d">{i.description}</span>}
    {i.people.length > 0 && (
      <span className="cc-ic-people">
        {i.people.slice(0, full ? 8 : 4).map((p) => (
          <span key={p.id} className={`cc-pp ${p.hidden ? '' : TALENT_TONE[p.status]}`} title={p.hidden ? undefined : p.status}>
            {p.actor ? `${p.name} · ${p.actor}` : p.name}
          </span>
        ))}
        {i.people.length > (full ? 8 : 4) && <span className="cc-pp">+{i.people.length - (full ? 8 : 4)}</span>}
      </span>
    )}
    {full && i.director && (
      <span className="cc-ic-r">
        <Clapperboard size={12} aria-hidden /> Director: {i.director}
        {i.coordinator ? ` · Coordinator: ${i.coordinator}` : ''}
      </span>
    )}
  </button>
);

// ---------------------------------------------------------------------------
// Talent: my schedule + availability
// ---------------------------------------------------------------------------
const MySchedule: React.FC<{ items: CCItem[]; mine: Set<string>; viewer: CCViewer; actions: CCActions; today: string; onOpen: (i: CCItem) => void }> = ({ items, mine, viewer, actions, today, onOpen }) => {
  const list = mySchedule(items, mine, today).slice(0, 12);
  const [block, setBlock] = useState(false);
  return (
    <section className="cc-card cc-mine" aria-label="My schedule">
      <div className="cc-sec-h">
        <h2>
          <CalendarCheck size={18} aria-hidden /> My production schedule
        </h2>
        <span className="cc-dim">
          {viewer.myCharacters!.map((c) => (c.actor ? `${c.name} (${c.actor})` : c.name)).join(', ')}
        </span>
      </div>
      {list.length ? (
        <ul className="cc-mine-l">
          {list.map((i) => (
            <li key={i.id}>
              <button type="button" className="cc-mine-i" onClick={() => onOpen(i)} style={{ ['--c' as any]: CATEGORY[i.category]?.color }}>
                <span className="cc-mine-d">
                  <b>{Number(i.start.slice(8))}</b>
                  <span>{MONTHS[Number(i.start.slice(5, 7)) - 1].slice(0, 3)}</span>
                </span>
                <span>
                  <b>{i.title}</b>
                  <span className="cc-dim">
                    {timeText(i)}
                    {i.location ? ` · ${i.location}` : ''}
                  </span>
                </span>
              </button>
              {i.people
                .filter((p) => mine.has(p.id))
                .map((p) => (
                  <AvailabilityControl key={p.id} item={i} person={p} actions={actions} compact />
                ))}
            </li>
          ))}
        </ul>
      ) : (
        <p className="pc-empty">No upcoming schedules require your characters.</p>
      )}
      {actions.onAvailability && (
        <div className="cc-block">
          <button type="button" className="cc-btn sm ghost" onClick={() => setBlock(!block)}>
            {block ? 'Close' : 'Mark dates I am unavailable'}
          </button>
          {block && <BlockDates chars={viewer.myCharacters!} onSave={async (cid, r, note) => (await actions.onAvailability!(null, cid, 'Unavailable', note, r), setBlock(false))} />}
        </div>
      )}
    </section>
  );
};

const BlockDates: React.FC<{ chars: { id: string; name: string; actor?: string }[]; onSave: (cid: string, r: { start: string; end: string }, note?: string) => Promise<void> }> = ({ chars, onSave }) => {
  const [cid, setCid] = useState(chars[0]?.id || '');
  const [s, setS] = useState('');
  const [e, setE] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="cc-blockf">
      {chars.length > 1 && (
        <select aria-label="Character" value={cid} onChange={(ev) => setCid(ev.target.value)}>
          {chars.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      <label>
        From <input type="date" value={s} onChange={(ev) => setS(ev.target.value)} aria-label="Unavailable from" />
      </label>
      <label>
        To <input type="date" value={e} min={s} onChange={(ev) => setE(ev.target.value)} aria-label="Unavailable to" />
      </label>
      <input placeholder="Reason (optional)" value={note} onChange={(ev) => setNote(ev.target.value)} aria-label="Reason" />
      <button
        type="button"
        className="cc-btn sm primary"
        disabled={busy || !isValidIso(s)}
        onClick={async () => {
          setBusy(true);
          await onSave(cid, { start: s, end: isValidIso(e) && e >= s ? e : s }, note.trim() || undefined);
          setBusy(false);
        }}
      >
        Save
      </button>
    </div>
  );
};

const AvailabilityControl: React.FC<{ item: CCItem; person: CCPerson; actions: CCActions; compact?: boolean }> = ({ item, person, actions, compact }) => {
  const [adj, setAdj] = useState(false);
  const [r, setR] = useState({ start: '', end: '', note: '' });
  const [busy, setBusy] = useState(false);
  if (!actions.onAvailability) return <TalentTag s={person.status} hidden={person.hidden} />;
  const send = async (status: AvailabilityResponse['status'], note?: string, range?: { start: string; end: string }) => {
    setBusy(true);
    await actions.onAvailability!(item, person.id, status, note, range);
    setBusy(false);
    setAdj(false);
  };
  return (
    <div className={`cc-avail ${compact ? 'compact' : ''}`}>
      <span className="cc-avail-who">
        {person.actor ? `${person.actor} as ${person.name}` : person.name} <TalentTag s={person.status} hidden={person.hidden} />
      </span>
      <span className="cc-avail-b">
        <button type="button" className="cc-btn sm ok" disabled={busy} onClick={() => send('Available')} aria-label={`Available — ${person.name}`}>
          <Check size={14} aria-hidden /> Available
        </button>
        <button type="button" className="cc-btn sm bad" disabled={busy} onClick={() => send('Unavailable')} aria-label={`Unavailable — ${person.name}`}>
          <X size={14} aria-hidden /> Unavailable
        </button>
        <button type="button" className="cc-btn sm ghost" disabled={busy} onClick={() => setAdj(!adj)} aria-expanded={adj}>
          Request adjustment
        </button>
      </span>
      {person.request && (
        <span className="cc-dim">
          Adjustment requested{person.request.start ? ` for ${person.request.start}${person.request.end && person.request.end !== person.request.start ? ` – ${person.request.end}` : ''}` : ''}
          {person.note ? ` — “${person.note}”` : ''}
        </span>
      )}
      {adj && (
        <span className="cc-adj">
          <input type="date" aria-label="Preferred date" value={r.start} onChange={(e) => setR({ ...r, start: e.target.value })} />
          <input type="date" aria-label="Preferred end date" value={r.end} min={r.start} onChange={(e) => setR({ ...r, end: e.target.value })} />
          <input placeholder="Reason" aria-label="Adjustment reason" value={r.note} onChange={(e) => setR({ ...r, note: e.target.value })} />
          <button
            type="button"
            className="cc-btn sm primary"
            disabled={busy || !r.note.trim()}
            onClick={() => send('Adjustment requested', r.note.trim(), isValidIso(r.start) ? { start: r.start, end: isValidIso(r.end) && r.end >= r.start ? r.end : r.start } : undefined)}
          >
            Send request
          </button>
        </span>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Event details
// ---------------------------------------------------------------------------
const DetailPanel: React.FC<{ i: CCItem; items: CCItem[]; viewer: CCViewer; actions: CCActions; onClose: () => void; today: string }> = ({ i, items, viewer, actions, onClose }) => {
  useEffect(() => {
    const k = (ev: KeyboardEvent) => ev.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', k);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  const [resched, setResched] = useState(false);
  const [r, setR] = useState({ start: i.start, end: i.end });
  const [busy, setBusy] = useState(false);
  const mine = new Set((viewer.myCharacters || []).map((c) => c.id));
  const related = items.filter(
    (x) => x.category === 'announcement' && x.id !== i.id && ((i.episodeId && x.episodeId === i.episodeId) || itemInRange(x, addDays(i.start, -7), addDays(i.end, 7)))
  );
  const canAct = i.source === 'episode' || i.source === 'event';
  const run = async (fn?: () => Promise<void>) => {
    if (!fn) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };
  const avPeople = i.people.filter((p) => mine.has(p.id) || (viewer.mode === 'internal' && (viewer.canStaff || viewer.canManage)));
  return (
    <div className="pc-mbg" onMouseDown={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div className="pc-modal cc-panel" role="dialog" aria-modal="true" aria-label={i.title} style={{ ['--c' as any]: CATEGORY[i.category]?.color }}>
        <div className="pc-modal-h">
          <div>
            <span className="pc-modal-k">
              <CatTag c={i.category} sub={i.sub || CATEGORY[i.category]?.label} /> <StatusTag i={i} />
              {i.timeSensitive && (
                <span className="cc-ts-flag">
                  <HardHat size={11} aria-hidden /> Time-sensitive content
                </span>
              )}
            </span>
            <h2>{i.title}</h2>
          </div>
          <button type="button" className="pc-ib" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <dl className="cc-facts">
          <dt>Date</dt>
          <dd>{when(i)}</dd>
          <dt>Time</dt>
          <dd>
            {i.startTime ? `${fmtTime12(i.startTime)}${i.endTime ? ` – ${fmtTime12(i.endTime)}` : ''}` : 'Not set'}
            {i.callTime ? ` · Call time ${fmtTime12(i.callTime)}` : ''}
            {i.duration ? ` · ${i.duration}` : ''}
          </dd>
          {i.episodeCode && (
            <>
              <dt>Episode</dt>
              <dd>
                {i.episodeCode}
                {i.episodeTitle ? ` — ${i.episodeTitle}` : ''}
              </dd>
            </>
          )}
          {i.topic && (
            <>
              <dt>Educational topic</dt>
              <dd>{i.topic}</dd>
            </>
          )}
          <dt>Location</dt>
          <dd>
            {i.location ? (
              <span className="cc-inl">
                <MapPin size={13} aria-hidden /> {i.location}
              </span>
            ) : (
              'Not set'
            )}
          </dd>
          <dt>Director</dt>
          <dd>{i.director || 'Not assigned'}</dd>
          {viewer.mode === 'internal' || i.coordinator ? (
            <>
              <dt>Production coordinator</dt>
              <dd>{i.coordinator || 'Not assigned'}</dd>
            </>
          ) : null}
          {i.constructionRef && i.constructionRef.length > 0 && (
            <>
              <dt>Construction reference</dt>
              <dd className="cc-dim">{i.constructionRef.join('; ')} (background reference only)</dd>
            </>
          )}
        </dl>
        {i.description && <p className="pc-desc">{i.description}</p>}

        {i.people.length > 0 && (
          <section className="cc-p-sec">
            <h3>
              <Users size={15} aria-hidden /> Characters & talent ({i.people.length})
            </h3>
            <ul className="cc-people">
              {i.people.map((p) => (
                <li key={p.id}>
                  <span>
                    <b>{p.name}</b>
                    <span className="cc-dim">{p.actor ? `Played by ${p.actor}` : 'Actor / actress not recorded'}{p.role ? ` · ${p.role}` : ''}</span>
                  </span>
                  <TalentTag s={p.status} hidden={p.hidden} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {(i.coordination.length > 0 || i.notes) && (
          <section className="cc-p-sec">
            {i.coordination.length > 0 && (
              <>
                <h3>Coordination requirements</h3>
                <ul className="cc-reqs">
                  {i.coordination.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </>
            )}
            {i.notes && (
              <>
                <h3>Production notes</h3>
                <p>{i.notes}</p>
              </>
            )}
          </section>
        )}

        {(i.photos.length > 0 || i.attachments.length > 0) && (
          <section className="cc-p-sec">
            <h3>Supporting files</h3>
            {i.photos.length > 0 && (
              <div className="pc-photos">
                {i.photos.map((p) => (
                  <figure key={p.url}>
                    <SecureImg src={p.url} alt={p.caption || i.title} loading="lazy" />
                    {p.caption && <figcaption>{p.caption}</figcaption>}
                  </figure>
                ))}
              </div>
            )}
            {i.attachments.length > 0 && (
              <ul className="pc-files-l">
                {i.attachments.map((a) => (
                  <li key={a.url}>
                    <button type="button" className="pc-link" onClick={() => void openDriveFile(a.url)}>
                      <Paperclip size={14} aria-hidden /> {a.title}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {related.length > 0 && (
          <section className="cc-p-sec">
            <h3>Related announcements</h3>
            <ul className="cc-rel">
              {related.map((x) => (
                <li key={x.id}>
                  <b>{x.title}</b> <span className="cc-dim">{when(x)}</span>
                  {x.description && <div className="cc-dim">{x.description}</div>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {avPeople.length > 0 && actions.onAvailability && canAct && i.status !== 'Cancelled' && (
          <section className="cc-p-sec">
            <h3>
              <UserCheck size={15} aria-hidden /> Update availability
            </h3>
            {avPeople.map((p) => (
              <AvailabilityControl key={p.id} item={i} person={p} actions={actions} />
            ))}
          </section>
        )}

        {canAct && (
          <div className="cc-actions">
            {viewer.canManage && actions.onConfirm && !i.confirmed && i.status !== 'Cancelled' && (
              <button type="button" className="cc-btn primary" disabled={busy} onClick={() => run(() => actions.onConfirm!(i))}>
                <Check size={15} aria-hidden /> Confirm Schedule
              </button>
            )}
            {actions.onEdit && i.source === 'event' && (viewer.canManage || (viewer.canStaff && i.proposed)) && (
              <button type="button" className="cc-btn" onClick={() => actions.onEdit!(i)}>
                Edit Schedule
              </button>
            )}
            {viewer.canManage && actions.onReschedule && i.status !== 'Completed' && (
              <button type="button" className="cc-btn" onClick={() => setResched(!resched)} aria-expanded={resched}>
                Reschedule
              </button>
            )}
            {viewer.canManage && actions.onCancel && i.source === 'event' && i.status !== 'Cancelled' && i.status !== 'Completed' && (
              <button type="button" className="cc-btn bad" disabled={busy} onClick={() => run(() => actions.onCancel!(i))}>
                Cancel Event
              </button>
            )}
            {i.episodeId && actions.onViewEpisode && (
              <button type="button" className="cc-btn ghost" onClick={() => actions.onViewEpisode!(i)}>
                View Related Episode
              </button>
            )}
          </div>
        )}
        {resched && (
          <div className="cc-resched">
            <label>
              New start <input type="date" value={r.start} onChange={(e) => setR({ ...r, start: e.target.value })} />
            </label>
            <label>
              New end <input type="date" value={r.end} min={r.start} onChange={(e) => setR({ ...r, end: e.target.value })} />
            </label>
            <button
              type="button"
              className="cc-btn primary"
              disabled={busy || !isValidIso(r.start)}
              onClick={() => run(async () => (await actions.onReschedule!(i, { start: r.start, end: isValidIso(r.end) && r.end >= r.start ? r.end : r.start }), setResched(false)))}
            >
              Save new date
            </button>
          </div>
        )}

        {i.history.length > 0 && (
          <section className="cc-p-sec">
            <h3>Schedule history</h3>
            <ul className="cc-hist">
              {i.history
                .slice()
                .sort((a, b) => b.at.localeCompare(a.at))
                .slice(0, 10)
                .map((h, n) => (
                  <li key={n}>
                    <span className="cc-dim">{new Date(h.at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</span> <b>{h.action}</b>
                    {(h.from || h.to) && (
                      <span>
                        {' '}
                        {h.from || '—'} → {h.to || '—'}
                      </span>
                    )}
                    {h.by && <span className="cc-dim"> · {h.by}</span>}
                  </li>
                ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
};

