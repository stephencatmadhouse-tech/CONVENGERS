/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client Command Center (2.0) — homeowner-friendly views of PUBLISHED data only:
 * Project Overview, Construction Progress, Project Timeline, Updates &
 * Announcements, Documents & Reports. Every figure comes from the latest
 * published project status (`snapshot`), which is calculated by the same
 * functions as the internal Command Center at the time of publication.
 */

import { UpcomingSchedule } from './ProductionCalendar.tsx';
import React, { useMemo, useState } from 'react';
import {
  Home,
  MapPin,
  CalendarDays,
  Flag,
  CalendarClock,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  Hammer,
  ArrowRight,
  Megaphone,
  ClipboardCheck,
  CalendarRange,
  FileText,
  Download,
  Lock,
  ChevronDown,
  Sparkles,
  Layers,
  Images,
  Search,
} from 'lucide-react';
import './client.css';
import type { PortalSnapshot, PortalRecord, PortalReport, ClientStatus, PortalActivity } from '../domain/portal.ts';
import { NOT_PROVIDED } from '../domain/portal.ts';
import { addDays, diffDays, fmtDate, fmtRange, monthLabel, todayIso } from '../domain/dates.ts';
import { clientEvents, productionCategoryOf } from '../domain/productionCalendar.ts';
import { Empty, Bar } from './portalUi.tsx';
import { StageArt, StatusBadge } from './Journey.tsx';
import { currentStageIndex } from '../domain/journey.ts';
import { SecureImg } from '../drive/SecureMedia.tsx';

export interface ClientCtx {
  snap?: PortalSnapshot;
  snapRec?: PortalRecord;
  reports: PortalRecord[];
  photos: PortalRecord[];
  documents: PortalRecord[];
  considerations: PortalRecord[];
  updates: PortalRecord[];
  /** Published Production Calendar events. */
  events?: PortalRecord[];
  /** Full published list (owner / executive / internal) — Production Alignment reads its record from here. */
  portalItems?: PortalRecord[];
  go: (t: string, p?: string) => void;
  param?: string;
  full: boolean;
  onLogin: () => void;
  audience?: string;
}

const PENDING = 'Pending update';
const pctTxt = (n: number | null | undefined) => (n === null || n === undefined ? PENDING : `${n.toFixed(1)}%`);

export const NoSnapshot = () => (
  <Empty>The project team has not yet published a project status update. Your home's progress will appear here once it has been reviewed and approved.</Empty>
);

/** Plain-language schedule status for homeowners. */
export function scheduleStatus(status: string): { label: string; tone: 'ok' | 'warn' | 'bad'; Icon: typeof CheckCircle2 } {
  if (status === 'On Track') return { label: 'On schedule', tone: 'ok', Icon: CheckCircle2 };
  if (status === 'At Risk') return { label: 'Slightly behind schedule', tone: 'warn', Icon: AlertTriangle };
  return { label: 'Behind schedule — recovery in progress', tone: 'bad', Icon: AlertTriangle };
}

const forecastOf = (s: PortalSnapshot) => s.forecastCompletion || s.projectedCompletion;

const Ring: React.FC<{ value: number; planned?: number }> = ({ value, planned }) => {
  const r = 54;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <svg viewBox="0 0 140 140" className="cx-ring" role="img" aria-label={`${v.toFixed(1)}% of construction completed`}>
      <circle cx="70" cy="70" r={r} fill="none" stroke="#eceef4" strokeWidth="14" />
      <circle cx="70" cy="70" r={r} fill="none" stroke="#7026c8" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 70 70)" />
      {planned !== undefined && (
        <line
          x1={70 + (r - 11) * Math.sin((planned / 100) * 2 * Math.PI)}
          y1={70 - (r - 11) * Math.cos((planned / 100) * 2 * Math.PI)}
          x2={70 + (r + 11) * Math.sin((planned / 100) * 2 * Math.PI)}
          y2={70 - (r + 11) * Math.cos((planned / 100) * 2 * Math.PI)}
          stroke="#1e1b4b"
          strokeWidth="3"
        />
      )}
      <text x="70" y="70" textAnchor="middle" className="cx-ring-v">
        {v.toFixed(1)}%
      </text>
      <text x="70" y="90" textAnchor="middle" className="cx-ring-l">
        completed
      </text>
    </svg>
  );
};

const MiniList: React.FC<{ items: PortalActivity[] | { name: string; finish?: string; start?: string; status: string }[]; empty: string; mode: 'now' | 'done' | 'next' }> = ({ items, empty, mode }) =>
  items.length ? (
    <ul className="cx-mini">
      {items.map((a, i) => (
        <li key={a.name + i}>
          <span className="cx-mini-t">{a.name}</span>
          <span className="cx-mini-s">
            {mode === 'done' ? `Completed ${fmtDate((a as any).actualFinish || a.finish)}` : mode === 'now' ? `Target ${fmtDate(a.finish)}` : `Starts ${fmtDate(a.start)}`}
          </span>
        </li>
      ))}
    </ul>
  ) : (
    <div className="cx-muted">{empty}</div>
  );

// ======================= A. PROJECT OVERVIEW =======================
export const ClientOverview: React.FC<ClientCtx> = ({ snap, snapRec, updates, considerations, photos, go, events }) => {
  if (!snap) return <NoSnapshot />;
  const st = scheduleStatus(snap.status);
  const forecast = forecastOf(snap);
  const lateBy = forecast && snap.targetCompletion ? diffDays(snap.targetCompletion, forecast) : 0;
  const acts = snap.activities || [];
  const now = (acts.length ? acts.filter((a) => a.status === 'In Progress' || a.status === 'Schedule Update Required') : snap.ongoing).slice(0, 4);
  const done = (acts.length
    ? acts.filter((a) => a.status === 'Completed').sort((a, b) => (b.actualFinish || b.finish || '').localeCompare(a.actualFinish || a.finish || ''))
    : snap.completed
  ).slice(0, 4);
  const next = (acts.length ? acts.filter((a) => a.status === 'Upcoming' && a.start && a.start >= snap.asOf).sort((a, b) => (a.start || '').localeCompare(b.start || '')) : snap.upcoming).slice(0, 4);
  const stages = snap.journey?.stages || [];
  const cur = stages.length ? stages[currentStageIndex(stages)] : undefined;
  const news = [...considerations, ...updates].sort((a, b) => (b.content?.date || b.publishedAt.slice(0, 10)).localeCompare(a.content?.date || a.publishedAt.slice(0, 10))).slice(0, 3);
  const msDone = snap.milestones.filter((m) => m.status === 'Completed');
  const msNext = snap.milestones.filter((m) => m.status !== 'Completed').sort((a, b) => (a.target || '9999').localeCompare(b.target || '9999')).slice(0, 3);
  const lastDone = [...msDone].sort((a, b) => (b.actual || b.target || '').localeCompare(a.actual || a.target || ''))[0];
  // current phase: the journey stage under way, or the phase with work in progress
  const phaseNow = cur?.name || snap.phases.filter((p) => p.actual > 0 && p.actual < 100).sort((a, b) => b.actual - a.actual)[0]?.label;
  const recentPhotos = photos.slice(0, 4);

  return (
    <div className="cx">
      <section className="cx-hero">
        <div className="cx-kicker">
          <Home size={14} aria-hidden /> Your Home Construction Dashboard
        </div>
        <h1 className="cx-title">{snap.projectName}</h1>
        {snap.profile?.welcome && <p className="cx-welcome">{snap.profile.welcome}</p>}
        <dl className="cx-facts">
          <div>
            <dt>Client</dt>
            <dd>{snap.profile?.clientName || NOT_PROVIDED}</dd>
          </div>
          <div>
            <dt>
              <MapPin size={13} aria-hidden /> Location
            </dt>
            <dd>{snap.profile?.location || NOT_PROVIDED}</dd>
          </div>
          <div>
            <dt>
              <CalendarDays size={13} aria-hidden /> Construction start
            </dt>
            <dd>{snap.startDate ? fmtDate(snap.startDate) : NOT_PROVIDED}</dd>
          </div>
          <div>
            <dt>
              <Flag size={13} aria-hidden /> Original target completion
            </dt>
            <dd>{snap.targetCompletion ? fmtDate(snap.targetCompletion) : NOT_PROVIDED}</dd>
          </div>
          <div>
            <dt>
              <CalendarClock size={13} aria-hidden /> Current estimated completion
            </dt>
            <dd>{forecast ? fmtDate(forecast) : PENDING}</dd>
          </div>
          <div>
            <dt>
              <Hammer size={13} aria-hidden /> Current phase
            </dt>
            <dd>{phaseNow || PENDING}</dd>
          </div>
          <div>
            <dt>
              <RefreshCw size={13} aria-hidden /> Last updated
            </dt>
            <dd>{snapRec ? fmtDate(snapRec.publishedAt.slice(0, 10)) : PENDING}</dd>
          </div>
        </dl>
      </section>

      <UpcomingSchedule events={events} snap={snap} go={go} />

      <section className="cx-big3">
        <div className="cx-card cx-progress">
          <Ring value={snap.actualPct} planned={snap.plannedPct} />
          <div className="cx-progress-b">
            <div className="cx-label">Overall construction progress</div>
            <div className="cx-big">{snap.actualPct.toFixed(1)}%</div>
            <p className="cx-muted">
              of the construction work is complete. The plan for {fmtDate(snap.asOf)} is {snap.plannedPct.toFixed(1)}% (marked on the ring).
            </p>
            <button type="button" className="cx-link" onClick={() => go('progress')}>
              See progress by category <ArrowRight size={14} aria-hidden />
            </button>
          </div>
        </div>
        <div className={`cx-card cx-status ${st.tone}`}>
          <div className="cx-label">Schedule status</div>
          <div className="cx-status-v">
            <st.Icon size={22} aria-hidden /> {st.label}
          </div>
          <p className="cx-muted">{snap.statusNote}</p>
        </div>
        <div className="cx-card">
          <div className="cx-label">Estimated project completion</div>
          <div className="cx-big sm">{forecast ? fmtDate(forecast) : PENDING}</div>
          <p className="cx-muted">
            {forecast && snap.targetCompletion
              ? lateBy > 0
                ? `${lateBy} day${lateBy === 1 ? '' : 's'} later than the original target of ${fmtDate(snap.targetCompletion)}.`
                : lateBy < 0
                  ? `${-lateBy} day${lateBy === -1 ? '' : 's'} ahead of the original target of ${fmtDate(snap.targetCompletion)}.`
                  : `On the original target date.`
              : 'The project team will confirm the completion date.'}
          </p>
        </div>
      </section>

      <section className="cx-three">
        <div className="cx-card">
          <h2 className="cx-h2">
            <Hammer size={16} aria-hidden /> Happening now
          </h2>
          <MiniList items={now} empty="No construction activities are in progress right now." mode="now" />
        </div>
        <div className="cx-card">
          <h2 className="cx-h2">
            <CheckCircle2 size={16} aria-hidden /> Recently completed
          </h2>
          <MiniList items={done} empty="No activities have been completed yet." mode="done" />
        </div>
        <div className="cx-card">
          <h2 className="cx-h2">
            <TrendingUp size={16} aria-hidden /> Coming next
          </h2>
          <MiniList items={next} empty="No upcoming activities published." mode="next" />
          <button type="button" className="cx-link" onClick={() => go('timeline')}>
            View the project timeline <ArrowRight size={14} aria-hidden />
          </button>
        </div>
      </section>

      <section className="cx-two">
        {cur && snap.journey && (
          <button type="button" className="cx-card cx-journey" onClick={() => go('journey')}>
            <span className="cx-journey-art">
              <StageArt stage={cur} journey={snap.journey} stageCount={snap.journey.stages.length} />
            </span>
            <span className="cx-journey-b">
              <span className="cx-label">Construction Journey 3D · current stage</span>
              <b>{cur.name}</b>
              <StatusBadge status={cur.status} />
              <span className="cx-link">
                Explore all stages <ArrowRight size={14} aria-hidden />
              </span>
            </span>
          </button>
        )}
        <div className="cx-card">
          <h2 className="cx-h2">
            <Megaphone size={16} aria-hidden /> Latest announcements
          </h2>
          {news.length ? (
            <ul className="cx-news">
              {news.map((n) => (
                <li key={n.id}>
                  <b className="cx-news-t">{n.title}</b>
                  <span className="cx-muted">
                    {fmtDate(n.content?.date || n.publishedAt.slice(0, 10))}
                    {n.content?.category ? ` · ${n.content.category}` : ''}
                  </span>
                  <p className="cx-news-p">{String(n.content?.text || '').slice(0, 160)}{String(n.content?.text || '').length > 160 ? '…' : ''}</p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="cx-muted">No announcements have been published yet.</div>
          )}
          <button type="button" className="cx-link" onClick={() => go('updates')}>
            All updates &amp; announcements <ArrowRight size={14} aria-hidden />
          </button>
        </div>
      </section>

      <section className="cx-two">
        <div className="cx-card">
          <h2 className="cx-h2">
            <Flag size={16} aria-hidden /> Milestones
          </h2>
          <div className="cx-ms-sum">
            <b>{msDone.length}</b> of {snap.milestones.length} completed
            {lastDone ? <span className="cx-muted"> · latest: {lastDone.label}{lastDone.actual ? ` (${fmtDate(lastDone.actual)})` : ''}</span> : null}
          </div>
          {msNext.length ? (
            <ul className="cx-ms">
              {msNext.map((m) => (
                <li key={m.label}>
                  <div>
                    <b>{m.label}</b>
                    <span>{m.targetText}</span>
                  </div>
                  <StatusBadge status={toClient(m.status)} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="cx-muted">{snap.milestones.length ? 'Every published milestone is complete.' : 'No milestones have been published yet.'}</div>
          )}
          <button type="button" className="cx-link" onClick={() => go('timeline')}>
            Full timeline <ArrowRight size={14} aria-hidden />
          </button>
        </div>
        <div className="cx-card">
          <h2 className="cx-h2">
            <Images size={16} aria-hidden /> Recent progress photos
          </h2>
          {recentPhotos.length ? (
            <div className="cx-thumbs cx-thumbs-4">
              {recentPhotos.map((p) => (
                <button key={p.id} type="button" onClick={() => go('gallery')} title={`${p.title} · ${fmtDate(p.content?.date)}`}>
                  <SecureImg src={p.content.url} alt={p.title} loading="lazy" />
                </button>
              ))}
            </div>
          ) : (
            <div className="cx-muted">No progress photographs have been published yet.</div>
          )}
          <button type="button" className="cx-link" onClick={() => go('gallery')}>
            Open the progress gallery <ArrowRight size={14} aria-hidden />
          </button>
        </div>
      </section>
    </div>
  );
};

// ======================= B. CONSTRUCTION PROGRESS =======================
const STATUS_TABS: { id: ClientStatus | 'all'; label: string }[] = [
  { id: 'In Progress', label: 'Ongoing' },
  { id: 'Completed', label: 'Completed' },
  { id: 'Upcoming', label: 'Not started' },
];

export const ClientProgress: React.FC<ClientCtx> = ({ snap, updates }) => {
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<ClientStatus | 'all'>('In Progress');
  if (!snap) return <NoSnapshot />;
  const cats = snap.categories;
  const acts = snap.activities || [];
  const count = (st: ClientStatus) => acts.filter((a) => a.status === st).length;
  const behind = count('Schedule Update Required');
  const inTab = (a: PortalActivity) => (tab === 'In Progress' ? a.status === 'In Progress' || a.status === 'Schedule Update Required' : tab === 'Upcoming' ? a.status === 'Upcoming' || a.status === 'On Hold' : a.status === tab);
  const listed = acts
    .filter(inTab)
    .sort((a, b) =>
      tab === 'Completed' ? (b.actualFinish || b.finish || '').localeCompare(a.actualFinish || a.finish || '') : (a.start || '9999').localeCompare(b.start || '9999')
    );
  const latest = updates.slice(0, 3);
  return (
    <div className="cx">
      <header className="cx-pagehead">
        <h1 className="cx-title">Construction Progress</h1>
        <p className="cx-muted">
          Progress is measured by work completed, weighted by the working days of each activity. The line on each bar shows where the plan expects the work to
          be on {fmtDate(snap.asOf)}.
        </p>
      </header>

      <section className="cx-sumrow" aria-label="Progress summary">
        <div className="cx-card cx-sum">
          <span className="cx-label">Overall progress</span>
          <b className="cx-sum-v">{snap.actualPct.toFixed(1)}%</b>
          <span className="cx-muted">planned {snap.plannedPct.toFixed(1)}%</span>
        </div>
        {acts.length > 0 && (
          <>
            <div className="cx-card cx-sum">
              <span className="cx-label">Completed</span>
              <b className="cx-sum-v">{count('Completed')}</b>
              <span className="cx-muted">of {acts.length} activities</span>
            </div>
            <div className="cx-card cx-sum">
              <span className="cx-label">Ongoing</span>
              <b className="cx-sum-v">{count('In Progress') + behind}</b>
              <span className="cx-muted">{behind ? `${behind} behind schedule` : 'on the approved plan'}</span>
            </div>
            <div className="cx-card cx-sum">
              <span className="cx-label">Not started</span>
              <b className="cx-sum-v">{count('Upcoming')}</b>
              <span className="cx-muted">{count('On Hold') ? `${count('On Hold')} on hold` : 'scheduled later'}</span>
            </div>
          </>
        )}
      </section>

      <div className="cx-legend" aria-label="Status legend">
        {(['Upcoming', 'In Progress', 'Completed', 'On Hold', 'Schedule Update Required'] as ClientStatus[]).map((st) => (
          <StatusBadge key={st} status={st} />
        ))}
      </div>

      {snap.phases.length > 0 && (
        <section className="cx-card">
          <h2 className="cx-h2">
            <Layers size={16} aria-hidden /> Construction phases
          </h2>
          {snap.phases.map((p) => (
            <div key={p.key} className="cx-phase">
              <span>{p.label}</span>
              <Bar value={p.actual} planned={p.planned} />
              <b>{p.actual.toFixed(0)}%</b>
            </div>
          ))}
        </section>
      )}

      {!cats?.length ? (
        // Older publications: progress by phase (shown above)
        null
      ) : (
        <>
        <h2 className="cx-h2 cx-sec">Progress by category</h2>
        <div className="cx-cats">
          {cats.map((c) => {
            const acts = (snap.activities || []).filter((a) => a.category === c.name);
            return (
              <article key={c.name} className={`cx-card cx-cat ${open === c.name ? 'open' : ''}`}>
                <div className="cx-cat-h">
                  <h2 className="cx-h2">{c.name}</h2>
                  <StatusBadge status={c.status} />
                </div>
                <div className="cx-cat-v">
                  <b>{pctTxt(c.actual)}</b>
                  {c.planned !== null && <span>planned {c.planned.toFixed(1)}%</span>}
                </div>
                <div className="cx-bar" aria-hidden>
                  <i style={{ width: `${Math.max(0, Math.min(100, c.actual ?? 0))}%` }} />
                  {c.planned !== null && <em style={{ left: `${Math.max(0, Math.min(100, c.planned))}%` }} />}
                </div>
                <dl className="cx-cat-dl">
                  <dt>Latest accomplishment</dt>
                  <dd>{c.latest ? `${c.latest}${c.latestDate ? ` · ${fmtDate(c.latestDate)}` : ''}` : 'Not yet started'}</dd>
                  <dt>Target completion</dt>
                  <dd>{c.target ? fmtDate(c.target) : PENDING}</dd>
                </dl>
                <button type="button" className="cx-link" aria-expanded={open === c.name} onClick={() => setOpen(open === c.name ? null : c.name)}>
                  {open === c.name ? 'Hide details' : `View details (${c.count} activities)`} <ChevronDown size={14} aria-hidden />
                </button>
                {open === c.name && (
                  <ul className="cx-acts">
                    {acts.map((a, i) => (
                      <li key={a.name + i}>
                        <div>
                          <b>{a.name}</b>
                          <span>
                            {a.phase} · {fmtRange(a.start, a.finish)}
                          </span>
                        </div>
                        <StatusBadge status={a.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
        </>
      )}

      {acts.length > 0 && (
        <section className="cx-card">
          <div className="cx-tabs" role="tablist" aria-label="Activities by status">
            {STATUS_TABS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          {listed.length ? (
            <ul className="cx-acts">
              {listed.slice(0, 40).map((a, i) => (
                <li key={a.name + i}>
                  <div>
                    <b>{a.name}</b>
                    <span>
                      {a.category} · {a.phase} ·{' '}
                      {a.status === 'Completed' ? `completed ${fmtDate(a.actualFinish || a.finish)}` : fmtRange(a.start, a.finish)}
                    </span>
                  </div>
                  <StatusBadge status={a.status} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="cx-muted">{tab === 'Completed' ? 'No activities have been completed yet.' : tab === 'Upcoming' ? 'Every activity has started.' : 'No construction activities are in progress right now.'}</div>
          )}
          {listed.length > 40 && <div className="cx-muted">Showing the first 40 of {listed.length}. See Progress by category for the full list.</div>}
        </section>
      )}

      <section className="cx-card">
        <h2 className="cx-h2">
          <Megaphone size={16} aria-hidden /> Latest construction updates
        </h2>
        {latest.length ? (
          latest.map((u) => (
            <article key={u.id} className="cx-note">
              <div className="cx-note-h">
                <b>{u.title}</b>
                <span>{fmtDate(u.content?.date || u.publishedAt.slice(0, 10))}</span>
              </div>
              <p>{u.content?.text}</p>
            </article>
          ))
        ) : (
          <div className="cx-muted">No construction updates have been published yet.</div>
        )}
      </section>
    </div>
  );
};

// ======================= C. PROJECT TIMELINE =======================
type TLEntry = { date: string; kind: 'milestone' | 'activity' | 'event' | 'update'; title: string; note: string; status?: ClientStatus };
const TL_KIND: Record<TLEntry['kind'], string> = { milestone: 'Milestone', activity: 'Activity', event: 'Project event', update: 'Update' };

/** Month-by-month entries — published records only (milestones, activity starts / completions, project events, updates). */
export function timelineEntries(snap: PortalSnapshot, events: PortalRecord[], updates: PortalRecord[]): TLEntry[] {
  const out: TLEntry[] = [];
  snap.milestones.forEach((m) => {
    const d = m.actual || m.target;
    if (d) out.push({ date: d, kind: 'milestone', title: m.label, note: m.actual ? 'Completed' : m.targetText, status: toClient(m.status) });
  });
  (snap.activities || []).forEach((a) => {
    if (a.status === 'Completed' && (a.actualFinish || a.finish)) out.push({ date: (a.actualFinish || a.finish)!, kind: 'activity', title: a.name, note: `Completed · ${a.category}`, status: 'Completed' });
    else if (a.start) out.push({ date: a.start, kind: 'activity', title: a.name, note: `${a.status === 'Upcoming' ? 'Planned start' : 'Started'} · ${a.category}`, status: a.status });
  });
  projectEvents(events).forEach((e) => out.push({ date: e.start, kind: 'event', title: e.title, note: [e.status, e.location].filter(Boolean).join(' · ') }));
  updates.forEach((u) => u.content?.date && out.push({ date: u.content.date, kind: 'update', title: u.title, note: String(u.content.text || '').slice(0, 120) }));
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

/** Published project events that are not production activities: inspections, site visits, deliveries, turnover, construction milestones. */
export function projectEvents(events: PortalRecord[]) {
  return clientEvents(events).filter((e) => !productionCategoryOf({ category: e.category, type: 'Other' }) && e.status !== 'Cancelled');
}

export const ClientTimeline: React.FC<ClientCtx> = ({ snap, updates, photos, events = [] }) => {
  const [open, setOpen] = useState<string | null>(null);
  const [view, setView] = useState<'stages' | 'months'>('stages');
  const [kind, setKind] = useState<TLEntry['kind'] | ''>('');
  const stages = useMemo(() => [...(snap?.journey?.stages || [])].sort((a, b) => (a.start || '9999').localeCompare(b.start || '9999')), [snap]);
  const entries = useMemo(() => (snap ? timelineEntries(snap, events, updates) : []), [snap, events, updates]);
  const projEvents = useMemo(() => projectEvents(events), [events]);
  if (!snap) return <NoSnapshot />;
  const today = todayIso();
  const months = new Map<string, TLEntry[]>();
  entries.filter((e) => !kind || e.kind === kind).forEach((e) => months.set(e.date.slice(0, 7), [...(months.get(e.date.slice(0, 7)) || []), e]));
  const nextEvents = projEvents.filter((e) => e.end >= todayIso()).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 5);
  return (
    <div className="cx">
      <header className="cx-pagehead">
        <h1 className="cx-title">Project Timeline</h1>
        <p className="cx-muted">The major stages of your home's construction in order, or every milestone, activity and project event month by month.</p>
        <div className="cx-tabs" role="tablist" aria-label="Timeline view">
          <button type="button" role="tab" aria-selected={view === 'stages'} className={view === 'stages' ? 'on' : ''} onClick={() => setView('stages')}>
            Chronological
          </button>
          <button type="button" role="tab" aria-selected={view === 'months'} className={view === 'months' ? 'on' : ''} onClick={() => setView('months')}>
            By month
          </button>
        </div>
      </header>
      {view === 'months' ? (
        <>
          <div className="cx-chips" role="group" aria-label="Show">
            {(['', 'milestone', 'activity', 'event', 'update'] as const).map((k) => (
              <button key={k || 'all'} type="button" aria-pressed={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
                {k ? `${TL_KIND[k]}s` : 'Everything'}
              </button>
            ))}
          </div>
          {months.size ? (
            [...months.entries()].map(([m, list]) => (
              <section key={m} className={`cx-card cx-month ${m === today.slice(0, 7) ? 'now' : ''}`}>
                <h2 className="cx-h2">
                  {monthLabel(m)}
                  {m === today.slice(0, 7) && <span className="cx-now">This month</span>}
                </h2>
                <ul className="cx-acts">
                  {list.map((e, i) => (
                    <li key={e.kind + e.title + i}>
                      <div>
                        <b>{e.title}</b>
                        <span>
                          {fmtDate(e.date)} · {TL_KIND[e.kind]}
                          {e.note ? ` · ${e.note}` : ''}
                        </span>
                      </div>
                      {e.status && <StatusBadge status={e.status} />}
                    </li>
                  ))}
                </ul>
              </section>
            ))
          ) : (
            <Empty>Nothing has been published for this view yet.</Empty>
          )}
        </>
      ) : (
      <>
      {nextEvents.length > 0 && (
        <section className="cx-card">
          <h2 className="cx-h2">
            <CalendarDays size={16} aria-hidden /> Upcoming project events
          </h2>
          <ul className="cx-ms">
            {nextEvents.map((e) => (
              <li key={e.id}>
                <div>
                  <b>{e.title}</b>
                  <span>
                    {fmtRange(e.start, e.end)}
                    {e.location ? ` · ${e.location}` : ''}
                  </span>
                </div>
                <span className="cx-muted">{e.status}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {stages.length ? (
        <ol className="cx-tl">
          {stages.map((s) => {
            const tone = s.status === 'Completed' ? 'done' : s.status === 'In Progress' ? 'now' : s.status === 'Schedule Update Required' ? 'late' : 'next';
            const inWindow = (d?: string) => !!d && !!s.start && !!s.finish && d >= s.start && d <= (s.actualFinish || s.finish);
            const stUpdates = updates.filter((u) => inWindow(u.content?.date));
            const stPhotos = photos.filter((p) => p.content?.stageId === s.id || (!p.content?.stageId && inWindow(p.content?.date)));
            return (
              <li key={s.id} className={`cx-tl-i ${tone} ${open === s.id ? 'open' : ''}`}>
                <span className="cx-tl-dot" aria-hidden />
                <button type="button" className="cx-tl-h" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>
                  <span className="cx-tl-name">{s.name}</span>
                  <span className="cx-tl-date">{s.start ? fmtRange(s.start, s.actualFinish || s.finish) : 'Dates pending update'}</span>
                  <StatusBadge status={s.status} />
                  {s.progress !== null && s.status !== 'Upcoming' && <span className="cx-tl-pct">{s.progress.toFixed(0)}%</span>}
                </button>
                {open === s.id && (
                  <div className="cx-tl-b">
                    <p>{s.description}</p>
                    {s.remark && <p className="cx-remark">{s.remark}</p>}
                    {s.activities.length ? (
                      <ul className="cx-acts">
                        {s.activities.map((a, i) => (
                          <li key={a.name + i}>
                            <div>
                              <b>{a.name}</b>
                              {a.finish && <span>Target {fmtDate(a.finish)}</span>}
                            </div>
                            <StatusBadge status={a.status} />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="cx-muted">No activities are linked to this stage yet.</div>
                    )}
                    {stUpdates.map((u) => (
                      <div key={u.id} className="cx-upd">
                        <b>{u.title}</b> · {fmtDate(u.content.date)}
                        <p>{u.content.text}</p>
                      </div>
                    ))}
                    {stPhotos.length > 0 && (
                      <div className="cx-thumbs">
                        {stPhotos.slice(0, 4).map((p) => (
                          <SecureImg key={p.id} src={p.content.url} alt={p.title} loading="lazy" />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <Empty>The construction stages will appear here once published.</Empty>
      )}

      <section className="cx-card">
        <h2 className="cx-h2">
          <Flag size={16} aria-hidden /> Key milestones
        </h2>
        <ul className="cx-ms">
          {snap.milestones.map((m) => (
            <li key={m.label}>
              <div>
                <b>{m.label}</b>
                <span>
                  {m.targetText}
                  {m.revised && m.baseline ? ` · originally ${fmtDate(m.baseline)}` : ''}
                  {m.actual ? ` · completed ${fmtDate(m.actual)}` : ''}
                </span>
              </div>
              <StatusBadge status={toClient(m.status)} />
            </li>
          ))}
        </ul>
        <div className="cx-muted" style={{ marginTop: 8 }}>
          Confirmed = committed date · Tentative = awaiting confirmation · Target = planned target, not yet a commitment.
        </div>
      </section>
      </>
      )}
    </div>
  );
};

function toClient(s: string): ClientStatus {
  if (/complete/i.test(s)) return 'Completed';
  if (/progress/i.test(s)) return 'In Progress';
  if (/behind|delay|schedule update/i.test(s)) return 'Schedule Update Required';
  return 'Upcoming';
}

// ======================= F. UPDATES & ANNOUNCEMENTS =======================
export const FEED_CATEGORIES = ['Project announcements', 'Construction updates', 'Schedule changes', 'Important reminders', 'Educational content', 'Production updates'] as const;
export type FeedCategory = (typeof FEED_CATEGORIES)[number];
export interface FeedItem {
  id: string;
  date: string;
  category: FeedCategory;
  title: string;
  text: string;
  impact?: string;
  image?: string;
  attachment?: { title: string; url: string };
  link?: { label: string; tab: string };
}

const UPDATE_CAT: Record<string, FeedCategory> = {
  'Construction update': 'Construction updates',
  'Important reminder': 'Important reminders',
  'Production update': 'Production updates',
  'Educational content': 'Educational content',
  'Project announcement': 'Project announcements',
};

/** One feed from every published source — newest first. Nothing is written here that was not published. */
export function updatesFeed(ctx: Pick<ClientCtx, 'snap' | 'updates' | 'considerations' | 'events' | 'portalItems'>, today = todayIso()): FeedItem[] {
  const out: FeedItem[] = [];
  const media = (c: any) => ({
    ...(typeof c?.image === 'string' && c.image ? { image: c.image } : {}),
    ...(c?.attachment?.url ? { attachment: { title: c.attachment.title || 'Attachment', url: c.attachment.url } } : {}),
  });
  ctx.updates.forEach((u) =>
    out.push({ id: u.id, date: u.content?.date || u.publishedAt.slice(0, 10), category: UPDATE_CAT[u.content?.category] || 'Construction updates', title: u.title, text: u.content?.text || '', ...media(u.content) })
  );
  ctx.considerations.forEach((c) => {
    const cat = String(c.content?.category || '');
    out.push({
      id: c.id,
      date: c.content?.date || c.publishedAt.slice(0, 10),
      category: /schedule/i.test(cat) ? 'Schedule changes' : /client action|reminder/i.test(cat) ? 'Important reminders' : 'Project announcements',
      title: c.title,
      text: c.content?.text || '',
      ...(c.content?.impact ? { impact: c.content.impact } : {}),
      ...media(c.content),
    });
  });
  (ctx.snap?.scheduleUpdates || []).forEach((u, i) =>
    out.push({ id: `sch-${i}`, date: u.at || ctx.snap!.asOf, category: 'Schedule changes', title: u.label, text: `Moved from ${u.from} to ${u.to}.`, link: { label: 'Project timeline', tab: 'timeline' } })
  );
  // production: announcements and schedule changes of published production events
  const since = addDays(today, -60);
  (ctx.events || [])
    .filter((r) => r.kind === 'event' && productionCategoryOf({ category: r.content?.category, type: 'Other' }))
    .forEach((r) => {
      const c = r.content;
      if (c.category === 'announcement')
        out.push({ id: `ann-${r.id}`, date: c.start, category: 'Production updates', title: c.title, text: c.description || '', link: { label: 'Production & Content Calendar', tab: 'calendar' } });
      else if (c.update && c.update.kind !== 'Added' && c.update.at.slice(0, 10) >= since)
        out.push({
          id: `upd-${r.id}`,
          date: c.update.at.slice(0, 10),
          category: 'Production updates',
          title: `${c.title} — ${c.update.kind.toLowerCase()}`,
          text: c.update.kind === 'Cancelled' ? 'This production activity has been cancelled.' : `Now scheduled for ${fmtRange(c.start, c.end)}.`,
          link: { label: 'Production & Content Calendar', tab: 'calendar' },
        });
    });
  // educational content released (library entries marked Published)
  const prod = (ctx.portalItems || []).filter((r) => r.kind === 'production').sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  ((prod?.content?.edu || []) as { id: string; code: string; title: string; visibility?: string; library?: { status?: string; publishedOn?: string; summary?: string; category?: string } }[])
    .filter((e) => e.visibility === 'published' && e.library?.publishedOn)
    .forEach((e) =>
      out.push({
        id: `edu-${e.id}`,
        date: e.library!.publishedOn!,
        category: 'Educational content',
        title: `Now available: ${e.title}`,
        text: [e.library?.category, e.library?.summary].filter(Boolean).join(' — '),
        link: { label: 'Educational Content', tab: 'edu' },
      })
    );
  return out.filter((x) => x.date <= addDays(today, 60)).sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

export const ClientUpdates: React.FC<ClientCtx> = (ctx) => {
  const { considerations, reports, go } = ctx;
  const [cat, setCat] = useState<FeedCategory | ''>('');
  const [n, setN] = useState(12);
  const action = considerations.filter((c) => /client action/i.test(c.content?.category || ''));
  const feed = useMemo(() => updatesFeed(ctx), [ctx.snap, ctx.updates, ctx.considerations, ctx.events, ctx.portalItems]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = feed.filter((f) => !cat || f.category === cat);
  const weekly = reports.find((r) => r.content?.type === 'weekly');
  const count = (c: FeedCategory) => feed.filter((f) => f.category === c).length;
  return (
    <div className="cx">
      <header className="cx-pagehead">
        <h1 className="cx-title">Updates &amp; Announcements</h1>
        <p className="cx-muted">News about your home from the project and production teams, newest first.</p>
      </header>

      {action.length > 0 && (
        <section className="cx-card cx-action">
          <h2 className="cx-h2">
            <ClipboardCheck size={16} aria-hidden /> Client action required
          </h2>
          {action.map((r) => (
            <article key={r.id} className="cx-note">
              <div className="cx-note-h">
                <b>{r.title}</b>
                <span>{fmtDate(r.content?.date || r.publishedAt.slice(0, 10))}</span>
              </div>
              <p>{r.content?.text}</p>
            </article>
          ))}
        </section>
      )}

      <div className="cx-chips" role="group" aria-label="Category">
        <button type="button" aria-pressed={!cat} className={!cat ? 'on' : ''} onClick={() => setCat('')}>
          All ({feed.length})
        </button>
        {FEED_CATEGORIES.filter((c) => count(c)).map((c) => (
          <button key={c} type="button" aria-pressed={cat === c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>
            {c} ({count(c)})
          </button>
        ))}
      </div>

      <section className="cx-card">
        <h2 className="cx-h2">
          <Sparkles size={16} aria-hidden /> {cat || 'Latest updates'}
        </h2>
        {shown.length ? (
          <>
            {shown.slice(0, n).map((f) => (
              <article key={f.id} className="cx-note">
                <span className="cx-upd-cat">{f.category}</span>
                <div className="cx-note-h">
                  <b>{f.title}</b>
                  <span>{fmtDate(f.date)}</span>
                </div>
                {f.text && <p>{f.text}</p>}
                {f.impact && <div className="cx-impact">Schedule impact: {f.impact}</div>}
                {f.image && <SecureImg className="cx-note-img" src={f.image} alt="" loading="lazy" />}
                {f.attachment && (
                  <a className="cx-att" href={f.attachment.url} target="_blank" rel="noopener noreferrer">
                    <Download size={14} aria-hidden /> {f.attachment.title}
                  </a>
                )}
                {f.link && (
                  <button type="button" className="cx-link" onClick={() => go(f.link!.tab)}>
                    {f.link.label} <ArrowRight size={14} aria-hidden />
                  </button>
                )}
              </article>
            ))}
            {shown.length > n && (
              <button type="button" className="cx-btn" onClick={() => setN(n + 12)}>
                Show more ({shown.length - n})
              </button>
            )}
          </>
        ) : (
          <div className="cx-muted">{cat ? `No ${cat.toLowerCase()} have been published.` : 'No updates have been published yet.'}</div>
        )}
      </section>

      <section className="cx-card">
        <h2 className="cx-h2">
          <FileText size={16} aria-hidden /> Weekly construction summary
        </h2>
        {weekly ? (
          <>
            <b>{weekly.title}</b>
            <div className="cx-muted">{fmtRange(weekly.periodStart, weekly.periodEnd)}</div>
            <p className="cx-news-p">{(weekly.content as PortalReport).executiveSummary || NOT_PROVIDED}</p>
            <button type="button" className="cx-link" onClick={() => go('weekly', weekly.id)}>
              Read the weekly report <ArrowRight size={14} aria-hidden />
            </button>
          </>
        ) : (
          <div className="cx-muted">No weekly report has been published yet.</div>
        )}
      </section>
    </div>
  );
};

// ======================= G. DOCUMENTS & REPORTS =======================
export const ClientDocuments: React.FC<ClientCtx> = ({ reports, documents, go, full, onLogin, audience }) => {
  const [q, setQ] = useState('');
  const weekly = reports.filter((r) => r.content?.type === 'weekly');
  const monthly = reports.filter((r) => r.content?.type === 'monthly');
  const byCat = new Map<string, PortalRecord[]>();
  documents
    .filter((d) => !q.trim() || [d.title, d.content?.description, d.content?.category].filter(Boolean).join(' ').toLowerCase().includes(q.trim().toLowerCase()))
    .forEach((d) => {
    const k = d.content?.category || 'Approved Project Documents';
    byCat.set(k, [...(byCat.get(k) || []), d]);
  });
  const ReportList: React.FC<{ list: PortalRecord[]; type: 'weekly' | 'monthly' }> = ({ list, type }) =>
    list.length ? (
      <ul className="cx-docs">
        {list.map((r) => (
          <li key={r.id}>
            <FileText size={18} aria-hidden />
            <div>
              <b>{r.title}</b>
              <span>
                {fmtRange(r.periodStart, r.periodEnd)} · published {fmtDate(r.publishedAt.slice(0, 10))}
              </span>
            </div>
            <button type="button" className="cx-btn" onClick={() => go(type, r.id)}>
              Open
            </button>
          </li>
        ))}
      </ul>
    ) : (
      <div className="cx-muted">No {type} reports have been published yet.</div>
    );
  return (
    <div className="cx">
      <header className="cx-pagehead">
        <h1 className="cx-title">Documents &amp; Reports</h1>
        <p className="cx-muted">Approved progress reports and project documents. Open a report to read or print it.</p>
      </header>
      <section className="cx-card">
        <h2 className="cx-h2">Weekly progress reports</h2>
        <ReportList list={weekly} type="weekly" />
      </section>
      <section className="cx-card">
        <h2 className="cx-h2">Monthly progress reports</h2>
        <ReportList list={monthly} type="monthly" />
      </section>
      <section className="cx-card">
        <h2 className="cx-h2">Approved project documents</h2>
        {documents.length > 3 && (
          <label className="cx-search" style={{ marginBottom: 12 }}>
            <Search size={15} aria-hidden />
            <input type="search" placeholder="Search documents" aria-label="Search documents" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        )}
        {!full && !documents.length ? (
          <div className="cx-locked">
            <Lock size={18} aria-hidden />
            <div>
              Approved project documents, references and turnover documents are available to the Project Owner and Executives
              {audience === 'external' ? ', and to you once the project team shares them with all stakeholders.' : '.'}{' '}
              {audience !== 'external' && (
                <>
                  <button type="button" className="pt-linkbtn" onClick={onLogin}>
                    Sign in
                  </button>{' '}
                  to view them.
                </>
              )}
            </div>
          </div>
        ) : byCat.size ? (
          [...byCat.entries()].map(([cat, list]) => (
            <div key={cat} className="cx-doccat">
              <h3>{cat}</h3>
              <ul className="cx-docs">
                {list.map((d) => (
                  <li key={d.id}>
                    <FileText size={18} aria-hidden />
                    <div>
                      <b>{d.title}</b>
                      <span>
                        {d.content?.description ? `${d.content.description} · ` : ''}
                        {d.content?.date ? fmtDate(d.content.date) : fmtDate(d.publishedAt.slice(0, 10))}
                      </span>
                    </div>
                    {d.content?.url ? (
                      <a className="cx-btn" href={d.content.url} target="_blank" rel="noopener noreferrer">
                        <Download size={14} aria-hidden /> Download
                      </a>
                    ) : (
                      <span className="cx-muted">{NOT_PROVIDED}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))
        ) : (
          <div className="cx-muted">{q ? 'No documents match your search.' : 'No documents have been published yet.'}</div>
        )}
        {!full && documents.length > 0 && <div className="cx-muted" style={{ marginTop: 10 }}>Some documents are available only to the Project Owner and Executives.</div>}
      </section>
    </div>
  );
};
