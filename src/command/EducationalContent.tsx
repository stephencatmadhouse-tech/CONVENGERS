/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * EDUCATIONAL CONTENT — Episodes 1–24 (time-sensitive production coordination).
 * Tabs: Episode Overview · Episode Management · Time-Sensitive Episodes · Production Readiness ·
 *       Content Calendar · Pending Topics & Clarifications.
 * Writes go to the existing records: episode dates / status / director and construction links through
 * the shared activity patch, production details through episodeProduction (edu, checklist, approvals).
 */

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ClipboardList,
  Download,
  ExternalLink,
  FileSpreadsheet,
  HardHat,
  Link2,
  MessageSquareText,
  Paperclip,
  Pencil,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { useCommand } from './context.tsx';
import { Banner, Empty, Field, Modal } from './ui.tsx';
import { useStore } from '../firebase/useStore.ts';
import { episodeProductionStore } from '../firebase/opsStores.ts';
import { EDU_LIBRARY_CATEGORIES, type EduClarification, type EduData, type EduLibraryStatus, type EduTopicStatus, type EduVisibility, type EpisodeProduction, type ProdChange } from '../types/index.ts';
import {
  EDU_FORMAT,
  EDU_LIGHT,
  TRIGGER_LABEL,
  EDU_VISIBILITY,
  buildEdu,
  eduAlerts,
  eduKpis,
  eduReport,
  eduWorkbook,
  validUrl,
  type EduEpisode,
} from '../domain/eduContent.ts';
import { EDU_MEETING } from '../domain/eduSeed.ts';
import { fmtDate, fmtRange, isValidIso } from '../domain/dates.ts';
import { useEditing, useProductionData } from './ProductionAlignmentAdmin.tsx';
import { ContentCalendar } from '../portal/ContentCalendar.tsx';
import { newFileId, uploadToDrive, validateFile, openDriveFile } from '../drive/driveClient.ts';
import { downloadFile } from './ui.tsx';
import { LOGO_SVG } from '../constants/assets.ts';
import '../portal/educational.css';

const nowIso = () => new Date().toISOString();
const when = (r?: { start: string; end: string }) => (r ? (r.start === r.end ? fmtDate(r.start) : fmtRange(r.start, r.end)) : 'Not set');
const TOPIC_STATUSES: EduTopicStatus[] = ['Confirmed', 'Proposed', 'For Clarification', 'For Confirmation', 'Pending'];

export function useEdu() {
  const live = useProductionData();
  const list = useMemo(() => buildEdu(live.data, live.records), [live.data, live.records]);
  return { ...live, list };
}

/** Read-only pieces shared with the client portal. */
export const EduLightDot: React.FC<{ e: Pick<EduEpisode, 'light' | 'reason'> }> = ({ e }) => <i className="ed-dot" style={{ background: EDU_LIGHT[e.light].color }} title={`${EDU_LIGHT[e.light].label}: ${e.reason}`} />;

// ===========================================================================
export const EducationalContent: React.FC<{ tab?: string; param?: string }> = ({ tab, param }) => {
  const { list, data, records } = useEdu();
  const { today, actions } = useCommand();
  const initial = param?.startsWith('ep=') ? decodeURIComponent(param.slice(3)) : null;
  const [open, setOpen] = useState<string | null>(initial);
  const [editing, setEditing] = useState<string | null>(null);
  const go = (id: string) => actions.navigate(`edu/manage/ep=${encodeURIComponent(id)}`);
  const t = tab || 'overview';
  return (
    <div className="edm">
      <EduHeader list={list} today={today} />
      {t === 'overview' && <Overview list={list} today={today} onOpen={go} />}
      {t === 'manage' && <Manage list={list} open={open} setOpen={setOpen} onEdit={setEditing} />}
      {t === 'time' && <TimeSensitive list={list} onOpen={go} />}
      {t === 'readiness' && <Readiness list={list} onOpen={go} />}
      {t === 'calendar' && <EduCalendar list={list} onOpen={go} />}
      {t === 'pending' && <Pending list={list} onOpen={go} />}
      {editing && list.some((e) => e.id === editing) && (
        <EduEditor e={list.find((x) => x.id === editing)!} rec={records.find((r) => r.id === editing)} p={data} onClose={() => setEditing(null)} />
      )}
    </div>
  );
};

const EduHeader: React.FC<{ list: EduEpisode[]; today: string }> = ({ list, today }) => (
  <header className="ed-head">
    <div>
      <span className="ed-kicker">
        <HardHat size={14} aria-hidden /> CONVENGERS BAHAY BUILD
      </span>
      <h1>Educational Content Episodes</h1>
      <p>Construction progress triggers production awareness — what to film, when, who is involved and why it is time-sensitive. Topics from the {EDU_MEETING}.</p>
    </div>
    <div className="ed-head-a">
      <button type="button" className="cc-btn" onClick={() => printEduReport(list, today)}>
        <Printer size={15} aria-hidden /> Report (PDF)
      </button>
      <button type="button" className="cc-btn" onClick={() => downloadFile(`convengers-educational-content-${today}.xls`, eduWorkbook(list, today), 'application/vnd.ms-excel')}>
        <FileSpreadsheet size={15} aria-hidden /> Excel
      </button>
    </div>
  </header>
);

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------
export const EduKpis: React.FC<{ list: EduEpisode[]; today: string }> = ({ list, today }) => {
  const k = eduKpis(list, today);
  const tiles: [string, number, string, string][] = [
    ['Total Episodes', k.total, `${list.filter((e) => e.format === 'standalone').length} standalone`, ''],
    ['Confirmed Topics', k.confirmedTopics, `of ${k.total}`, k.confirmedTopics === k.total ? 'good' : ''],
    ['Pending Clarification', k.pendingClarification, 'topics or open items', k.pendingClarification ? 'warn' : 'good'],
    ['Ready for Production', k.ready, 'all requirements met', k.ready ? 'good' : ''],
    ['Scheduled for Shooting', k.scheduled, 'confirmed dates', ''],
    ['Completed', k.completed, 'published / archived', k.completed ? 'good' : ''],
    ['Time-Sensitive', k.timeSensitive, 'construction-dependent', 'accent'],
    ['Overdue Requirements', k.overdue, 'missed or past due', k.overdue ? 'bad' : 'good'],
  ];
  return (
    <section className="ed-kpis" aria-label="Key performance indicators">
      {tiles.map(([l, v, s, tone]) => (
        <div key={l} className={`ed-kpi ${tone}`}>
          <b>{v}</b>
          <span>{l}</span>
          <small>{s}</small>
        </div>
      ))}
    </section>
  );
};

export const ProgressTracker: React.FC<{ list: EduEpisode[]; onOpen?: (id: string) => void }> = ({ list, onOpen }) => (
  <section className="cc-card">
    <div className="cc-sec-h">
      <h2>
        <ClipboardList size={18} aria-hidden /> Episode Progress Tracker
      </h2>
      <span className="ed-legend">
        {Object.entries(EDU_LIGHT).map(([k, v]) => (
          <span key={k}>
            <i style={{ background: v.color }} /> {v.label}
          </span>
        ))}
      </span>
    </div>
    <div className="ed-tracker">
      {list.map((e) => (
        <button key={e.id} type="button" className={`ed-tile ${e.light}`} style={{ ['--c' as any]: EDU_LIGHT[e.light].color }} onClick={() => onOpen?.(e.id)} disabled={!onOpen} title={`${e.code} — ${e.title}\n${e.reason}`}>
          <span className="ed-tile-n">{e.number}</span>
          <span className="ed-tile-t">{e.title}</span>
          <span className="ed-tile-b">
            <i style={{ width: `${e.readiness.pct}%` }} />
          </span>
          <span className="ed-tile-s">
            {e.classification === 'time' && <HardHat size={11} aria-hidden />} {e.readiness.pct}%
          </span>
        </button>
      ))}
    </div>
  </section>
);

export const EduTimeline: React.FC<{ list: EduEpisode[]; today: string; onOpen?: (id: string) => void }> = ({ list, today, onOpen }) => {
  const dated = list.map((e) => ({ e, d: e.confirmed || e.proposed || e.target || e.window }));
  const keys = [...new Set([today.slice(0, 7), ...dated.filter((x) => x.d).map((x) => x.d!.start.slice(0, 7))])].sort();
  const months: string[] = [];
  if (keys.length) {
    let cur = keys[0];
    while (cur <= keys[keys.length - 1] && months.length < 18) {
      months.push(cur);
      const [y, m] = cur.split('-').map(Number);
      cur = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    }
  }
  const undated = dated.filter((x) => !x.d);
  return (
    <section className="cc-card">
      <div className="cc-sec-h">
        <h2>
          <CalendarDays size={18} aria-hidden /> Educational Content Production Timeline
        </h2>
      </div>
      <div className="ed-tl">
        {months.map((mk) => {
          const eps = dated.filter((x) => x.d && x.d.start.slice(0, 7) === mk);
          return (
            <div key={mk} className={`ed-tl-m ${mk === today.slice(0, 7) ? 'cur' : ''}`}>
              <h3>{new Date(`${mk}-01T00:00:00`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</h3>
              {eps.map(({ e, d }) => (
                <button key={e.id} type="button" className="ed-tl-chip" style={{ ['--c' as any]: EDU_LIGHT[e.light].color }} onClick={() => onOpen?.(e.id)} disabled={!onOpen}>
                  <b>{e.code}</b> {e.title}
                  <small>
                    {e.confirmed ? 'Shoot ' : e.proposed || e.target ? 'Proposed ' : 'Construction window '}
                    {when(d)}
                  </small>
                </button>
              ))}
              {!eps.length && <span className="cc-dim">—</span>}
            </div>
          );
        })}
      </div>
      {undated.length > 0 && <p className="cc-dim ed-note">Not yet dated: {undated.map((x) => x.e.code).join(', ')}</p>}
    </section>
  );
};

export const Dependencies: React.FC<{ list: EduEpisode[]; onOpen?: (id: string) => void }> = ({ list, onOpen }) => {
  const map = new Map<string, { name: string; start?: string; finish?: string; status: string; delayed: boolean; eps: EduEpisode[] }>();
  list
    .filter((e) => e.classification === 'time')
    .forEach((e) =>
      e.milestones.forEach((m) => {
        const cur = map.get(m.id) || { name: m.name, start: m.actualStart || m.start, finish: m.actualFinish || m.finish, status: m.status, delayed: m.delayed, eps: [] };
        cur.eps.push(e);
        map.set(m.id, cur);
      })
    );
  const rows = [...map.values()].sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  const unlinked = list.filter((e) => e.classification === 'time' && !e.milestones.length);
  return (
    <section className="cc-card">
      <div className="cc-sec-h">
        <h2>
          <Link2 size={18} aria-hidden /> Construction Milestone Dependencies
        </h2>
      </div>
      <ul className="ed-deps">
        {rows.map((r) => (
          <li key={r.name + r.start} className={r.delayed ? 'late' : r.status === 'Completed' ? 'done' : ''}>
            <div>
              <b>{r.name}</b>
              <span className="cc-dim">
                {fmtRange(r.start, r.finish)} · {r.delayed ? 'Delayed' : r.status}
              </span>
            </div>
            <div className="ed-dep-eps">
              {r.eps.map((e) => (
                <button key={e.id} type="button" className="ed-chip" style={{ ['--c' as any]: EDU_LIGHT[e.light].color }} onClick={() => onOpen?.(e.id)} disabled={!onOpen}>
                  {e.code} · {e.depStatus}
                </button>
              ))}
            </div>
          </li>
        ))}
        {unlinked.map((e) => (
          <li key={e.id}>
            <div>
              <b>{e.code} — {e.title}</b>
              <span className="cc-dim">Time-sensitive · no specific construction milestone linked</span>
            </div>
            <div className="ed-dep-eps">
              <span className="ed-chip" style={{ ['--c' as any]: '#f97316' }}>
                {e.siteCondition || 'Site condition to confirm'}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};

const Overview: React.FC<{ list: EduEpisode[]; today: string; onOpen: (id: string) => void }> = ({ list, today, onOpen }) => {
  const k = eduKpis(list, today);
  const alerts = eduAlerts(list, today);
  const upcoming = list
    .filter((e) => e.status !== 'Completed' && ((e.confirmed || e.proposed || e.target) && (e.confirmed || e.proposed || e.target)!.end >= today || (e.window && e.window.end >= today)))
    .sort((a, b) => ((a.confirmed || a.proposed || a.target || a.window)!.start).localeCompare((b.confirmed || b.proposed || b.target || b.window)!.start))
    .slice(0, 8);
  const decisions = list.filter((e) => e.openClarifications || e.topicStatus === 'Pending' || e.topicStatus === 'For Confirmation').slice(0, 10);
  const [allAlerts, setAll] = useState(false);
  return (
    <>
      <EduKpis list={list} today={today} />
      <section className="cc-card">
        <div className="cc-sec-h">
          <h2>
            <AlertTriangle size={18} aria-hidden /> Needs immediate attention
          </h2>
          <span className="cc-dim">{alerts.length} alerts</span>
        </div>
        <AlertList alerts={allAlerts ? alerts : alerts.slice(0, 6)} onOpen={onOpen} />
        {alerts.length > 6 && (
          <button type="button" className="cc-btn sm ghost" onClick={() => setAll(!allAlerts)}>
            {allAlerts ? 'Show fewer' : `Show all ${alerts.length}`}
          </button>
        )}
      </section>
      <ProgressTracker list={list} onOpen={onOpen} />
      <div className="ed-two">
        <section className="cc-card">
          <div className="cc-sec-h">
            <h2>
              <ShieldCheck size={18} aria-hidden /> Production Readiness
            </h2>
            <b className="ed-big">{k.readiness}%</b>
          </div>
          {[
            ['Content', k.content],
            ['Production', k.production],
            ['Post-production', k.post],
          ].map(([l, v]) => (
            <div key={l as string} className="ed-bar-row">
              <span>{l}</span>
              <span className="ed-bar">
                <i style={{ width: `${v}%` }} />
              </span>
              <b>{v}%</b>
            </div>
          ))}
          <p className="cc-dim ed-note">{k.ready} of {k.total} episodes meet every mandatory content and production requirement.</p>
        </section>
        <section className="cc-card">
          <div className="cc-sec-h">
            <h2>
              <CalendarDays size={18} aria-hidden /> Upcoming Shooting Requirements
            </h2>
          </div>
          {upcoming.length ? (
            <ul className="ed-list">
              {upcoming.map((e) => (
                <li key={e.id}>
                  <button type="button" className="pc-link" onClick={() => onOpen(e.id)}>
                    <EduLightDot e={e} /> <b>{e.code}</b> {e.title}
                  </button>
                  <span className="cc-dim">
                    {e.confirmed ? `Confirmed ${when(e.confirmed)}` : e.proposed || e.target ? `Proposed ${when(e.proposed || e.target)}` : `Window ${when(e.window)} — no date yet`}
                    {e.capture ? ` · ${e.capture}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pc-empty">No upcoming shooting requirements.</p>
          )}
        </section>
      </div>
      <EduTimeline list={list} today={today} onOpen={onOpen} />
      <div className="ed-two">
        <Dependencies list={list} onOpen={onOpen} />
        <section className="cc-card">
          <div className="cc-sec-h">
            <h2>
              <MessageSquareText size={18} aria-hidden /> Pending Content Decisions
            </h2>
          </div>
          {decisions.length ? (
            <ul className="ed-list">
              {decisions.map((e) => (
                <li key={e.id}>
                  <button type="button" className="pc-link" onClick={() => onOpen(e.id)}>
                    <b>{e.code}</b> {e.title} <span className={`ed-ts ${e.topicStatus.replace(/\s/g, '').toLowerCase()}`}>{e.topicStatus}</span>
                  </button>
                  <span className="cc-dim">{e.clarifications.filter((c) => c.status === 'Open').map((c) => c.text).slice(0, 2).join(' · ') || 'Topic to be confirmed'}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pc-empty">No pending content decisions.</p>
          )}
        </section>
      </div>
    </>
  );
};

export const AlertList: React.FC<{ alerts: ReturnType<typeof eduAlerts>; onOpen?: (id: string) => void }> = ({ alerts, onOpen }) =>
  alerts.length ? (
    <ul className="ed-alerts">
      {alerts.map((a) => (
        <li key={a.key} className={a.priority.toLowerCase()}>
          <div className="ed-al-h">
            <span className={`ed-pr ${a.priority.toLowerCase()}`}>{a.priority}</span>
            <span className="ed-al-k">{TRIGGER_LABEL[a.trigger]}</span>
          </div>
          <button type="button" className="pc-link ed-al-t" onClick={() => onOpen?.(a.episodeId)} disabled={!onOpen}>
            {a.episode}
          </button>
          {a.milestone && <p className="cc-dim">Construction: {a.milestone}</p>}
          <p>{a.reason}</p>
          <p>
            <b>Action:</b> {a.action}
          </p>
          <p className="cc-dim">
            Responsible: {a.responsible}
            {a.targetDate ? ` · by ${fmtDate(a.targetDate)}` : ''}
          </p>
        </li>
      ))}
    </ul>
  ) : (
    <p className="pc-empty">No alerts — every episode is aligned with the construction schedule.</p>
  );

// ---------------------------------------------------------------------------
// Episode management
// ---------------------------------------------------------------------------
const Manage: React.FC<{ list: EduEpisode[]; open: string | null; setOpen: (id: string | null) => void; onEdit: (id: string) => void }> = ({ list, open, setOpen, onEdit }) => {
  const [q, setQ] = useState('');
  const [f, setF] = useState('');
  const shown = list.filter(
    (e) =>
      (!q.trim() || `${e.code} ${e.title} ${e.filmTitle} ${e.topic} ${e.points.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase())) &&
      (!f || (f === 'time' ? e.classification === 'time' : f === 'flexible' ? e.classification === 'flexible' : f === 'attention' ? e.light === 'red' || e.light === 'orange' : e.topicStatus === f))
  );
  return (
    <section className="cc-card">
      <div className="cc-searchrow">
        <label className="cc-search">
          <input type="search" placeholder="Search episodes, topics, notes…" aria-label="Search episodes" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="pa-sel" aria-label="Filter episodes" value={f} onChange={(e) => setF(e.target.value)}>
          <option value="">All 24 episodes</option>
          <option value="attention">Needs attention</option>
          <option value="time">Time-sensitive</option>
          <option value="flexible">Non-time-sensitive</option>
          {TOPIC_STATUSES.map((s) => (
            <option key={s} value={s}>
              Topic: {s}
            </option>
          ))}
        </select>
      </div>
      <div className="ed-cards">
        {shown.map((e) => (
          <EpisodeCard key={e.id} e={e} open={open === e.id} onToggle={() => setOpen(open === e.id ? null : e.id)} onEdit={() => onEdit(e.id)} />
        ))}
        {!shown.length && <Empty>No episodes match.</Empty>}
      </div>
    </section>
  );
};

const EpisodeCard: React.FC<{ e: EduEpisode; open: boolean; onToggle: () => void; onEdit: () => void }> = ({ e, open, onToggle, onEdit }) => {
  const { canEdit, isManager, actions } = useCommand();
  const ops = useEduOps();
  return (
    <article className={`ed-card ${open ? 'open' : ''}`} style={{ ['--c' as any]: EDU_LIGHT[e.light].color }} id={`ed-${e.id}`}>
      <button type="button" className="ed-card-h" onClick={onToggle} aria-expanded={open}>
        {open ? <ChevronDown size={18} aria-hidden /> : <ChevronRight size={18} aria-hidden />}
        <span className="ed-no">{e.code}</span>
        <span className="ed-card-t">
          <b>{e.title}</b>
          <span className="cc-dim">
            Film: {e.filmTitle} · {e.format === 'standalone' ? 'Standalone' : '3 min'}
          </span>
        </span>
        <span className={`ed-ts ${e.topicStatus.replace(/\s/g, '').toLowerCase()}`}>{e.topicStatus}</span>
        <span className={`ed-cls ${e.classification}`}>{e.classification === 'time' ? 'Time-sensitive' : 'Non-time-sensitive'}</span>
        <span className="ed-st">{e.status}</span>
        <span className={`ed-vis ${e.visibility}`} title={`Client library: ${EDU_VISIBILITY[e.visibility].note}`}>
          {EDU_VISIBILITY[e.visibility].label}
        </span>
        <span className="ed-pct">{e.readiness.pct}%</span>
      </button>
      {open && (
        <div className="ed-card-b">
          <p className={`ed-reason ${e.light}`}>
            <i style={{ background: EDU_LIGHT[e.light].color }} /> {EDU_LIGHT[e.light].label} — {e.reason}
          </p>
          <div className="ed-grid">
            <dl className="ed-dl">
              <dt>Episode number</dt>
              <dd>{e.code}</dd>
              <dt>Episode title</dt>
              <dd>
                {e.title} <span className="cc-dim">(film title: {e.filmTitle})</span>
              </dd>
              <dt>Format</dt>
              <dd>
                {EDU_FORMAT[e.format].label} — {EDU_FORMAT[e.format].parts}
              </dd>
              <dt>Educational topic</dt>
              <dd>{e.topic || 'For confirmation'}</dd>
              <dt>Episode description</dt>
              <dd>{e.description || <span className="cc-dim">Not yet written</span>}</dd>
              <dt>Educational objective</dt>
              <dd>{e.objective || <span className="cc-dim">Not yet established</span>}</dd>
              <dt>Construction phase / milestone</dt>
              <dd>
                {e.milestones.length ? e.milestones.map((m) => `${m.name} (${fmtRange(m.actualStart || m.start, m.actualFinish || m.finish)})`).join('; ') : e.classification === 'time' ? 'Not linked yet' : 'Not required'}
                {e.linkSuggested && <span className="cc-dim"> — suggested link</span>}
              </dd>
              <dt>Construction dependency</dt>
              <dd>
                <b>{e.depStatus}</b>
                {e.capture ? ` · ${e.capture}` : ''}
                {e.dependencyNote ? ` · ${e.dependencyNote}` : ''}
              </dd>
              <dt>Required site condition</dt>
              <dd>{e.siteCondition || <span className="cc-dim">Not specified</span>}</dd>
            </dl>
            <dl className="ed-dl">
              <dt>Assigned characters / talents</dt>
              <dd>{e.cast.length ? e.cast.map((c) => `${c.name}${c.actor ? ` (${c.actor})` : ''} — ${c.availability}`).join(', ') : 'Not assigned'}</dd>
              <dt>Technical resource person</dt>
              <dd>{e.techPerson || (e.techSuggested ? <span className="cc-dim">Suggested in the notes: {e.techSuggested}</span> : <span className="cc-dim">Not assigned</span>)}</dd>
              <dt>Director / production lead</dt>
              <dd>{e.director || 'Not assigned'}</dd>
              <dt>Proposed shooting date</dt>
              <dd>
                {when(e.proposed || e.target)}
                {e.window && !e.confirmed && <span className="cc-dim"> · construction window {when(e.window)} (reference only)</span>}
              </dd>
              <dt>Confirmed shooting date</dt>
              <dd>{e.confirmed ? when(e.confirmed) : 'Not confirmed'}</dd>
              <dt>Target completion date</dt>
              <dd>{e.targetCompletion ? fmtDate(e.targetCompletion) : <span className="cc-dim">Not set</span>}</dd>
              <dt>Production status</dt>
              <dd>{e.status}</dd>
              <dt>Content approval</dt>
              <dd>
                {e.contentApproval}
                {e.scriptApproved ? ` · script approved by ${e.scriptApproved.by}` : ''}
                {e.contentApprovalNote ? ` · “${e.contentApprovalNote}”` : ''}
              </dd>
              {e.mentions && (
                <>
                  <dt>Named in the notes</dt>
                  <dd>{e.mentions}</dd>
                </>
              )}
            </dl>
          </div>
          <div className="ed-grid">
            <div>
              <h4>Meeting notes ({EDU_MEETING})</h4>
              <ul className="ed-points">
                {e.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4>Notes and clarifications</h4>
              <ul className="ed-clar">
                {e.clarifications.map((c) => (
                  <li key={c.id} className={c.status === 'Open' ? 'open' : 'done'}>
                    {c.status === 'Open' ? <Circle size={14} aria-hidden /> : <CheckCircle2 size={14} aria-hidden />} {c.text}
                    {c.answer && <div className="cc-dim">Answer: {c.answer}</div>}
                  </li>
                ))}
                {!e.clarifications.length && <li className="cc-dim">None recorded.</li>}
              </ul>
              {e.notes && <p className="ed-notes">{e.notes}</p>}
              {e.references.length > 0 && (
                <>
                  <h4>Reference videos / links</h4>
                  <ul className="ed-refs">
                    {e.references.map((r) => (
                      <li key={r}>
                        <a href={r} target="_blank" rel="noopener noreferrer">
                          <ExternalLink size={13} aria-hidden /> {r}
                        </a>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {e.attachments.length > 0 && (
                <>
                  <h4>Attachments</h4>
                  <ul className="ed-refs">
                    {e.attachments.map((a) => (
                      <li key={a.fileId}>
                        <button type="button" className="pc-link" onClick={() => void openDriveFile(`/api/drive/file/${encodeURIComponent(a.fileId)}`)}>
                          <Paperclip size={13} aria-hidden /> {a.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
          <div className="ed-actions">
            {canEdit && (
              <button type="button" className="cc-btn primary sm" onClick={onEdit}>
                <Pencil size={14} aria-hidden /> Edit episode
              </button>
            )}
            {isManager && !e.scriptApproved && (
              <button type="button" className="cc-btn sm" onClick={() => ops.approveScript(e)}>
                Approve script
              </button>
            )}
            {isManager && e.contentApproval !== 'Approved' && (
              <button type="button" className="cc-btn sm" onClick={() => ops.approveContent(e, 'Approved')}>
                Approve episode
              </button>
            )}
            {isManager && e.contentApproval !== 'Revisions Requested' && (
              <button type="button" className="cc-btn sm ghost" onClick={() => ops.approveContent(e, 'Revisions Requested')}>
                Request revisions
              </button>
            )}
            <button type="button" className="cc-btn sm ghost" onClick={() => actions.navigate(`palign/episodes/id=${encodeURIComponent(e.id)}`)}>
              Production details, cast &amp; dates
            </button>
          </div>
          {e.history.length > 0 && (
            <details className="ed-hist">
              <summary>Change history ({e.history.length})</summary>
              <ul>
                {e.history.slice(0, 15).map((h, i) => (
                  <li key={i}>
                    <span className="cc-dim">{new Date(h.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span> <b>{h.action}</b>
                    {(h.from || h.to) && ` ${h.from || '—'} → ${h.to || '—'}`}
                    {h.by && <span className="cc-dim"> · {h.by}</span>}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </article>
  );
};

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------
function useEduOps() {
  const { user, actions, isManager } = useCommand();
  const ed = useEditing();
  const recs = useStore(episodeProductionStore);
  const recOf = (id: string): EpisodeProduction => recs.items.find((r) => r.id === id) || { id };
  const log = (rec: EpisodeProduction, h: Omit<ProdChange, 'at' | 'by'>): ProdChange[] => [...(rec.history || []), { at: nowIso(), by: user.name, ...h }];
  const seedEdu = (e: EduEpisode, rec: EpisodeProduction): EduData => ({ ...(rec.edu || {}), clarifications: rec.edu?.clarifications || e.clarifications });
  return {
    saveEdu: async (e: EduEpisode, patch: Partial<EduData>, action: string, extra: Partial<EpisodeProduction> = {}) => {
      const rec = recOf(e.id);
      const next: EpisodeProduction = { ...rec, ...extra, edu: { ...seedEdu(e, rec), ...patch }, history: log(rec, { action }) };
      const ok = await ed.save(JSON.parse(JSON.stringify(next)));
      if (ok) actions.toast(`${e.code}: ${action}`);
      return ok;
    },
    setProductionCheck: async (e: EduEpisode, key: string, v: boolean, label: string) => {
      const rec = recOf(e.id);
      return ed.save({ ...rec, checklist: { ...(rec.checklist || {}), [key]: v }, history: log(rec, { action: `${v ? 'Checked' : 'Unchecked'}: ${label}` }) });
    },
    approveScript: async (e: EduEpisode) => {
      const rec = recOf(e.id);
      if (await ed.save({ ...rec, eduApproval: { ...(rec.eduApproval || {}), script: { by: user.name, at: nowIso() } }, history: log(rec, { action: 'Script approved' }) })) actions.toast(`${e.code}: script approved`);
    },
    approveContent: async (e: EduEpisode, status: 'Approved' | 'Revisions Requested') => {
      const note = status === 'Revisions Requested' ? window.prompt('What needs to change?') || undefined : undefined;
      if (status === 'Revisions Requested' && !note) return;
      const rec = recOf(e.id);
      if (await ed.save({ ...rec, eduApproval: { ...(rec.eduApproval || {}), content: { status, by: user.name, at: nowIso(), ...(note ? { note } : {}) } }, history: log(rec, { action: status === 'Approved' ? 'Episode approved' : 'Revisions requested', note }) }))
        actions.toast(`${e.code}: ${status === 'Approved' ? 'episode approved' : 'revisions requested'}`);
    },
    classify: async (e: EduEpisode, c: 'time' | 'flexible') => {
      const rec = recOf(e.id);
      if (await ed.save({ ...rec, classification: c, history: log(rec, { action: 'Classification changed', from: e.classSuggested ? `${e.classification === 'time' ? 'Time-sensitive' : 'Non-time-sensitive'} (suggested)` : e.classification, to: c === 'time' ? 'Time-sensitive' : 'Non-time-sensitive' }) }))
        actions.toast(`${e.code}: ${c === 'time' ? 'time-sensitive' : 'non-time-sensitive'}`);
    },
    confirmLinks: async (e: EduEpisode, ids: string[]) => {
      const reg = ed.regOf(e.id);
      if (reg && (await actions.patchActivity(reg, { dependsOn: ids }))) {
        const rec = recOf(e.id);
        await ed.save({ ...rec, history: log(rec, { action: 'Construction milestones linked', to: e.milestones.filter((m) => ids.includes(m.id)).map((m) => m.name).join('; ') || ids.join(', ') }) });
      }
    },
    ed,
  };
}

const EduEditor: React.FC<{ e: EduEpisode; rec?: EpisodeProduction; p: ReturnType<typeof useProductionData>['data']; onClose: () => void }> = ({ e, rec, p, onClose }) => {
  const { canEdit, isManager, actions, user } = useCommand();
  const ops = useEduOps();
  const [f, setF] = useState({
    title: e.title,
    topic: e.topic,
    description: e.description || '',
    objective: e.objective || '',
    topicStatus: e.topicStatus,
    techPerson: e.techPerson || '',
    siteCondition: e.siteCondition || '',
    dependencyNote: e.dependencyNote || '',
    targetCompletion: e.targetCompletion || '',
    references: e.references.join('\n'),
    notes: e.notes || '',
    proposeStart: '',
    proposeEnd: '',
    director: e.director || '',
    libCategory: rec?.edu?.library?.category || '',
    libSummary: rec?.edu?.library?.summary || '',
    libThumb: rec?.edu?.library?.thumbnail || '',
    libVideo: rec?.edu?.library?.video || '',
    libDate: rec?.edu?.library?.publishedOn || '',
    libStatus: rec?.edu?.library?.status || '',
    visibility: (rec?.eduVisibility || 'internal') as EduVisibility,
  });
  const [att, setAtt] = useState(e.attachments);
  const [errs, setErrs] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (x: Partial<typeof f>) => setF((v) => ({ ...v, ...x }));
  const upload = async (files: FileList | null) => {
    if (!files) return;
    setBusy(true);
    const er: string[] = [];
    for (const file of Array.from(files)) {
      const bad = validateFile(file, false);
      if (bad) {
        er.push(bad);
        continue;
      }
      try {
        const fileId = newFileId();
        await uploadToDrive(file, { fileId, folderKey: 'supporting', reportingDate: p.today, kind: 'document', category: 'Educational Content', description: `${e.code} ${e.title} — ${file.name}` });
        setAtt((a) => [...a, { fileId, title: file.name }]);
      } catch (err) {
        er.push(`${file.name}: ${err instanceof Error ? err.message : 'upload failed'}`);
      }
    }
    setErrs(er);
    setBusy(false);
  };
  const save = async () => {
    const er: string[] = [];
    const refs = f.references.split('\n').map((x) => x.trim()).filter(Boolean);
    if (!f.title.trim()) er.push('Enter the episode title.');
    if (f.topicStatus === 'Confirmed' && !f.topic.trim()) er.push('A confirmed topic needs the educational topic.');
    if (f.topicStatus === 'Confirmed' && !f.objective.trim()) er.push('A confirmed topic needs the educational objective.');
    refs.forEach((r) => !validUrl(r) && er.push(`Not a valid link: ${r}`));
    if (f.targetCompletion && !isValidIso(f.targetCompletion)) er.push('Target completion date is not valid.');
    if (f.proposeStart && !isValidIso(f.proposeStart)) er.push('Proposed shooting date is not valid.');
    if (f.proposeEnd && f.proposeStart && f.proposeEnd < f.proposeStart) er.push('The proposed end date is before the start date.');
    if (f.libThumb.trim() && !validUrl(f.libThumb)) er.push('The thumbnail is not a valid link.');
    if (f.libVideo.trim() && !validUrl(f.libVideo)) er.push('The video / learning material is not a valid link.');
    if (f.libDate && !isValidIso(f.libDate)) er.push('The publication date is not valid.');
    if (f.visibility !== 'internal' && !f.libCategory) er.push('Choose a library category before approving the entry for stakeholders.');
    if (f.visibility !== 'internal' && !f.libSummary.trim() && !f.objective.trim()) er.push('Add a short description (or the educational objective) before approving the entry for stakeholders.');
    if (f.visibility === 'published' && !f.libVideo.trim()) er.push('A published entry needs its video or learning material link.');
    if (f.visibility === 'published' && !f.libDate) er.push('A published entry needs its publication date.');
    setErrs(er);
    if (er.length) return;
    setBusy(true);
    const changes: string[] = [];
    if (f.topicStatus !== e.topicStatus) changes.push(`Topic ${f.topicStatus.toLowerCase()}`);
    const ok = await ops.saveEdu(
      e,
      {
        title: f.title.trim(),
        topic: f.topic.trim(),
        description: f.description.trim() || undefined,
        objective: f.objective.trim() || undefined,
        topicStatus: f.topicStatus,
        techPerson: f.techPerson.trim() || undefined,
        siteCondition: f.siteCondition.trim() || undefined,
        dependencyNote: f.dependencyNote.trim() || undefined,
        targetCompletion: f.targetCompletion || undefined,
        references: refs,
        notes: f.notes.trim() || undefined,
        attachments: att,
        library: {
          ...(f.libCategory ? { category: f.libCategory } : {}),
          ...(f.libSummary.trim() ? { summary: f.libSummary.trim() } : {}),
          ...(f.libThumb.trim() ? { thumbnail: f.libThumb.trim() } : {}),
          ...(f.libVideo.trim() ? { video: f.libVideo.trim() } : {}),
          ...(f.libDate ? { publishedOn: f.libDate } : {}),
          ...(f.libStatus ? { status: f.libStatus as EduLibraryStatus } : {}),
        },
      },
      [...changes, ...(isManager && f.visibility !== e.visibility ? [`Client visibility: ${EDU_VISIBILITY[f.visibility].label}`] : [])].join(', ') || 'Episode details updated',
      isManager && f.visibility !== e.visibility ? { eduVisibility: f.visibility } : {}
    );
    if (ok && f.proposeStart) {
      const pe = p.episodes.find((x) => x.id === e.id)!;
      const r = { start: f.proposeStart, end: f.proposeEnd || f.proposeStart };
      if (isManager) await ops.ed.patchHelper.approve(pe, r, 'Shooting date set in Educational Content', p);
      else await ops.ed.patchHelper.propose(pe, r, 'Proposed in Educational Content');
    }
    if (ok && isManager && f.director.trim() !== (e.director || '')) {
      const reg = ops.ed.regOf(e.id);
      if (reg) await actions.patchActivity(reg, { owner: f.director.trim() });
    }
    setBusy(false);
    if (ok) onClose();
  };
  void user;
  return (
    <Modal
      title={`${e.code} — ${e.title}`}
      sub={`Film title: ${e.filmTitle} · ${EDU_FORMAT[e.format].label} · ${e.classification === 'time' ? 'Time-sensitive' : 'Non-time-sensitive'}`}
      onClose={onClose}
      width={920}
      footer={
        <>
          <button type="button" className="cv-btn ghost" onClick={onClose}>
            Cancel
          </button>
          {canEdit && (
            <button type="button" className="cv-btn primary" disabled={busy} onClick={save}>
              Save episode
            </button>
          )}
        </>
      }
    >
      {errs.length > 0 && (
        <Banner kind="error">
          {errs.map((x) => (
            <div key={x}>{x}</div>
          ))}
        </Banner>
      )}
      <fieldset className="cv-fieldset" disabled={!canEdit}>
        <legend>Episode</legend>
        <Field label="Episode title *">
          <input className="cv-input" value={f.title} onChange={(x) => set({ title: x.target.value })} />
        </Field>
        <Field label="Topic status">
          <select className="cv-select" value={f.topicStatus} onChange={(x) => set({ topicStatus: x.target.value as EduTopicStatus })}>
            {TOPIC_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Educational topic" className="full">
          <input className="cv-input" value={f.topic} onChange={(x) => set({ topic: x.target.value })} />
        </Field>
        <Field label="Episode description" className="full">
          <textarea className="cv-textarea" rows={2} value={f.description} onChange={(x) => set({ description: x.target.value })} />
        </Field>
        <Field label="Educational objective" className="full">
          <textarea className="cv-textarea" rows={2} value={f.objective} onChange={(x) => set({ objective: x.target.value })} />
        </Field>
      </fieldset>
      <fieldset className="cv-fieldset" disabled={!canEdit}>
        <legend>Construction & schedule</legend>
        <Field label="Required site condition" className="full">
          <input className="cv-input" value={f.siteCondition} onChange={(x) => set({ siteCondition: x.target.value })} />
        </Field>
        <Field label="Construction dependency note" className="full">
          <input className="cv-input" value={f.dependencyNote} onChange={(x) => set({ dependencyNote: x.target.value })} />
        </Field>
        <Field label={isManager ? 'Shooting date (confirms it)' : 'Propose shooting date'} hint={e.window ? `Construction window: ${when(e.window)} (reference only)` : undefined}>
          <input type="date" className="cv-input" value={f.proposeStart} onChange={(x) => set({ proposeStart: x.target.value })} />
        </Field>
        <Field label="Shooting end date">
          <input type="date" className="cv-input" value={f.proposeEnd} min={f.proposeStart} onChange={(x) => set({ proposeEnd: x.target.value })} />
        </Field>
        <Field label="Target completion date">
          <input type="date" className="cv-input" value={f.targetCompletion} onChange={(x) => set({ targetCompletion: x.target.value })} />
        </Field>
      </fieldset>
      <fieldset className="cv-fieldset" disabled={!canEdit}>
        <legend>People</legend>
        <Field label="Director / production lead">
          <input className="cv-input" value={f.director} disabled={!isManager} onChange={(x) => set({ director: x.target.value })} />
        </Field>
        <Field label="Technical resource person" hint={e.techSuggested ? `Suggested in the notes: ${e.techSuggested}` : undefined}>
          <input className="cv-input" value={f.techPerson} onChange={(x) => set({ techPerson: x.target.value })} />
        </Field>
        <p className="cv-dim full">Characters, actors and their availability are managed in Production Alignment and the Production & Content Calendar.</p>
      </fieldset>
      <fieldset className="cv-fieldset" disabled={!canEdit}>
        <legend>Client library (Educational Content in the client portal)</legend>
        <Field label="Library category">
          <select className="cv-select" value={f.libCategory} onChange={(x) => set({ libCategory: x.target.value })}>
            <option value="">Not set</option>
            {EDU_LIBRARY_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Content status" hint="Published is set by releasing the entry (visibility).">
          <select className="cv-select" value={f.libStatus} onChange={(x) => set({ libStatus: x.target.value })}>
            <option value="">Follow production progress</option>
            <option>Upcoming</option>
            <option>In Progress</option>
          </select>
        </Field>
        <Field label="Short description for clients" className="full" hint="Plain language, no internal notes. Falls back to the educational objective.">
          <textarea className="cv-textarea" rows={2} value={f.libSummary} onChange={(x) => set({ libSummary: x.target.value })} />
        </Field>
        <Field label="Thumbnail / featured image link" className="full" hint="A public image link (for example the video thumbnail). Google Drive files are never made public automatically.">
          <input className="cv-input" value={f.libThumb} onChange={(x) => set({ libThumb: x.target.value })} />
        </Field>
        <Field label="Video or learning material link" className="full" hint="Shown to clients only once the entry is Published.">
          <input className="cv-input" value={f.libVideo} onChange={(x) => set({ libVideo: x.target.value })} />
        </Field>
        <Field label="Publication date">
          <input type="date" className="cv-input" value={f.libDate} onChange={(x) => set({ libDate: x.target.value })} />
        </Field>
        <Field label="Client visibility" hint={isManager ? EDU_VISIBILITY[f.visibility].note : 'Set by a director, project manager or administrator.'}>
          <select className="cv-select" aria-label="Client visibility" value={f.visibility} disabled={!isManager} onChange={(x) => set({ visibility: x.target.value as EduVisibility })}>
            {(Object.keys(EDU_VISIBILITY) as EduVisibility[]).map((v) => (
              <option key={v} value={v}>
                {EDU_VISIBILITY[v].label}
              </option>
            ))}
          </select>
        </Field>
      </fieldset>
      <fieldset className="cv-fieldset" disabled={!canEdit}>
        <legend>References, notes & attachments</legend>
        <Field label="Reference videos / links (one per line)" className="full">
          <textarea className="cv-textarea" rows={3} value={f.references} onChange={(x) => set({ references: x.target.value })} />
        </Field>
        <Field label="Notes" className="full">
          <textarea className="cv-textarea" rows={2} value={f.notes} onChange={(x) => set({ notes: x.target.value })} />
        </Field>
        <div className="full">
          <ul className="ed-refs">
            {att.map((a) => (
              <li key={a.fileId}>
                <Paperclip size={13} aria-hidden /> {a.title}{' '}
                <button type="button" className="cv-linkbtn" onClick={() => setAtt(att.filter((x) => x.fileId !== a.fileId))}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <label className="cv-btn sm">
            <Download size={14} aria-hidden /> Attach files (Google Drive)
            <input type="file" multiple hidden onChange={(x) => upload(x.target.files)} />
          </label>
        </div>
      </fieldset>
    </Modal>
  );
};

// ---------------------------------------------------------------------------
// Time-sensitive episodes
// ---------------------------------------------------------------------------
const DEP_TONE: Record<string, string> = {
  'Missed Shooting Window': 'red',
  'Last Opportunity to Shoot': 'red',
  'Construction Activity in Progress': 'orange',
  'Shooting Coordination Required': 'orange',
  'Milestone Not Linked': 'orange',
  'Ready for Educational Shoot': 'green',
  'Construction Activity Completed': 'green',
  'Upcoming Construction Activity': 'gray',
  'Not Construction-Dependent': 'gray',
};

const TimeSensitive: React.FC<{ list: EduEpisode[]; onOpen: (id: string) => void }> = ({ list, onOpen }) => {
  const { isManager, canEdit } = useCommand();
  const ops = useEduOps();
  const ts = list.filter((e) => e.classification === 'time');
  const flex = list.filter((e) => e.classification !== 'time');
  return (
    <>
      <Banner kind="info">
        Classifications and construction links marked <b>suggested</b> come from the {EDU_MEETING}. Review each episode: confirm or change the classification and confirm the construction milestones. Construction dates are
        reference dates — a shooting date is only set when the production team proposes it and the director confirms it.
      </Banner>
      <section className="cc-card">
        <div className="cc-sec-h">
          <h2>
            <HardHat size={18} aria-hidden /> A. Time-sensitive educational content ({ts.length})
          </h2>
        </div>
        <div className="ed-ts-list">
          {ts.map((e) => (
            <article key={e.id} className={`ed-tsc ${DEP_TONE[e.depStatus]}`}>
              <div className="ed-tsc-h">
                <button type="button" className="pc-link" onClick={() => onOpen(e.id)}>
                  <b>{e.code}</b> {e.title}
                </button>
                <span className={`ed-dep ${DEP_TONE[e.depStatus]}`}>{e.depStatus}</span>
              </div>
              <dl className="ed-dl">
                <dt>Construction milestone</dt>
                <dd>
                  {e.milestones.length ? e.milestones.map((m) => `${m.name} · ${fmtRange(m.actualStart || m.start, m.actualFinish || m.finish)} · ${m.delayed ? 'Delayed' : m.status}`).join(' | ') : 'Not linked'}
                  {e.linkSuggested && <em className="ed-sugg"> suggested</em>}
                </dd>
                <dt>What to film</dt>
                <dd>{e.capture || 'To be defined'}</dd>
                <dt>Required site condition</dt>
                <dd>{e.siteCondition || 'To be defined'}</dd>
                <dt>Production alert</dt>
                <dd>{e.alertText || '—'}</dd>
                <dt>Shooting date</dt>
                <dd>{e.confirmed ? `Confirmed ${when(e.confirmed)}` : e.proposed || e.target ? `Proposed ${when(e.proposed || e.target)}` : 'Not proposed'}</dd>
              </dl>
              {canEdit && (
                <div className="ed-actions">
                  {isManager && e.classSuggested && (
                    <button type="button" className="cc-btn sm" onClick={() => ops.classify(e, 'time')}>
                      Confirm time-sensitive
                    </button>
                  )}
                  {isManager && (
                    <button type="button" className="cc-btn sm ghost" onClick={() => ops.classify(e, 'flexible')}>
                      Mark non-time-sensitive
                    </button>
                  )}
                  {e.linkSuggested && e.milestones.length > 0 && (
                    <button type="button" className="cc-btn sm ghost" onClick={() => ops.confirmLinks(e, e.milestones.map((m) => m.id))}>
                      Confirm construction links
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
      <section className="cc-card">
        <div className="cc-sec-h">
          <h2>
            <BookOpen size={18} aria-hidden /> B. Non-time-sensitive educational content ({flex.length})
          </h2>
        </div>
        <ul className="ed-flex">
          {flex.map((e) => (
            <li key={e.id}>
              <button type="button" className="pc-link" onClick={() => onOpen(e.id)}>
                <EduLightDot e={e} /> <b>{e.code}</b> {e.title}
              </button>
              <span className="cc-dim">{e.classSuggested ? 'suggested' : 'confirmed'} · can be filmed independently of construction</span>
              {isManager && (
                <span className="ed-actions">
                  {e.classSuggested && (
                    <button type="button" className="cc-btn sm" onClick={() => ops.classify(e, 'flexible')}>
                      Confirm
                    </button>
                  )}
                  <button type="button" className="cc-btn sm ghost" onClick={() => ops.classify(e, 'time')}>
                    Mark time-sensitive
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
};

// ---------------------------------------------------------------------------
// Production readiness
// ---------------------------------------------------------------------------
const Readiness: React.FC<{ list: EduEpisode[]; onOpen: (id: string) => void }> = ({ list, onOpen }) => {
  const { canEdit } = useCommand();
  const ops = useEduOps();
  const [open, setOpen] = useState<string | null>(null);
  // optimistic ticks: the box changes at once; the saved record follows
  const [tick, setTick] = useState<Record<string, boolean>>({});
  return (
    <section className="cc-card">
      <div className="cc-sec-h">
        <h2>
          <ShieldCheck size={18} aria-hidden /> Production Readiness Tracker
        </h2>
        <span className="cc-dim">Automatic items update from the records; an episode is production-ready only when every content and production item is complete.</span>
      </div>
      <ul className="ed-ready">
        {list.map((e) => (
          <li key={e.id}>
            <button type="button" className="ed-ready-h" onClick={() => setOpen(open === e.id ? null : e.id)} aria-expanded={open === e.id}>
              <EduLightDot e={e} />
              <b>{e.code}</b>
              <span className="ed-ready-t">{e.title}</span>
              {(['content', 'production', 'post'] as const).map((g) => (
                <span key={g} className="ed-mini" title={`${g} ${e.readiness[g]}%`}>
                  <small>{g === 'post' ? 'Post' : g[0].toUpperCase() + g.slice(1)}</small>
                  <span className="ed-bar">
                    <i style={{ width: `${e.readiness[g]}%` }} />
                  </span>
                </span>
              ))}
              <b className="ed-pct">{e.readiness.pct}%</b>
              <span className={`ed-rd ${e.readiness.ready ? 'yes' : ''}`}>{e.readiness.ready ? 'Production-ready' : 'Not ready'}</span>
            </button>
            {open === e.id && (
              <div className="ed-checks">
                {(['Content', 'Production', 'Post-Production'] as const).map((g) => (
                  <div key={g}>
                    <h4>{g}</h4>
                    {e.checklist
                      .filter((c) => c.group === g)
                      .map((c) => (
                        <label key={c.key} className={`ed-check ${c.done ? 'done' : ''}`}>
                          {c.edit && canEdit ? (
                            <input
                              type="checkbox"
                              checked={tick[`${e.id}:${c.key}`] ?? c.done}
                              onChange={async (x) => {
                                const v = x.target.checked;
                                const k = `${e.id}:${c.key}`;
                                setTick((t) => ({ ...t, [k]: v }));
                                const ok =
                                  c.edit!.store === 'production'
                                    ? await ops.setProductionCheck(e, c.edit!.key, v, c.label)
                                    : await ops.saveEdu(e, { checklist: { ...(ops.ed.recOf(e.id).edu?.checklist || {}), [c.edit!.key]: v } }, `${v ? 'Checked' : 'Unchecked'}: ${c.label}`);
                                setTick(({ [k]: _x, ...rest }) => (ok ? rest : rest));
                              }}
                              aria-label={`${e.code} ${c.label}`}
                            />
                          ) : c.done ? (
                            <CheckCircle2 size={15} aria-hidden />
                          ) : (
                            <Circle size={15} aria-hidden />
                          )}
                          <span>{c.label}</span>
                          {c.auto && <small className="cc-dim">automatic</small>}
                        </label>
                      ))}
                  </div>
                ))}
                {e.readiness.missing.length > 0 && <p className="cc-dim">Missing for production: {e.readiness.missing.join(', ')}.</p>}
                <button type="button" className="cc-btn sm ghost" onClick={() => onOpen(e.id)}>
                  Open episode
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};

// ---------------------------------------------------------------------------
// Content calendar
// ---------------------------------------------------------------------------
const EduCalendar: React.FC<{ list: EduEpisode[]; onOpen: (id: string) => void }> = ({ list, onOpen }) => {
  const { data } = useEdu();
  const { isManager, canEdit, today, actions } = useCommand();
  const ids = new Set(list.map((e) => e.id));
  const calData = useMemo(
    () => ({
      ...data,
      episodes: data.episodes.filter((e) => ids.has(e.id)),
      calendar: data.calendar ? { ...data.calendar, events: data.calendar.events.filter((ev) => ev.episodeId && ids.has(ev.episodeId)) } : data.calendar,
    }),
    [data] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const upcoming = list.filter((e) => e.status !== 'Completed' && (e.confirmed || e.proposed || e.target) && (e.confirmed || e.proposed || e.target)!.end >= today);
  const dependent = list.filter((e) => e.classification === 'time' && e.status !== 'Completed');
  return (
    <>
      <EduTimeline list={list} today={today} onOpen={onOpen} />
      <div className="ed-two">
        <section className="cc-card">
          <div className="cc-sec-h">
            <h2>Upcoming shoots</h2>
          </div>
          {upcoming.length ? (
            <ul className="ed-list">
              {upcoming.map((e) => (
                <li key={e.id}>
                  <button type="button" className="pc-link" onClick={() => onOpen(e.id)}>
                    <EduLightDot e={e} /> <b>{e.code}</b> {e.title}
                  </button>
                  <span className="cc-dim">
                    {e.confirmed ? `Confirmed ${when(e.confirmed)}` : `Proposed ${when(e.proposed || e.target)}`} · {e.cast.length} characters · {e.director || 'Director not assigned'} · Priority {e.priority}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pc-empty">No upcoming shoots.</p>
          )}
        </section>
        <section className="cc-card">
          <div className="cc-sec-h">
            <h2>Construction-dependent shoots</h2>
          </div>
          <ul className="ed-list">
            {dependent.map((e) => (
              <li key={e.id}>
                <button type="button" className="pc-link" onClick={() => onOpen(e.id)}>
                  <EduLightDot e={e} /> <b>{e.code}</b> {e.title}
                </button>
                <span className="cc-dim">
                  {e.milestones.map((m) => m.name).join('; ') || 'No milestone linked'}
                  {e.window ? ` · window ${when(e.window)}` : ''} · {e.depStatus}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <ContentCalendar
        data={calData}
        viewer={{ mode: 'internal', canManage: isManager, canStaff: canEdit }}
        actions={{ onViewEpisode: (i) => i.episodeId && actions.navigate(`edu/manage/ep=${encodeURIComponent(i.episodeId)}`), onNew: canEdit ? () => actions.navigate('prodcal/schedule') : undefined }}
        note="Episode shoots and episode-linked production events. Use the types Educational segment, Film segment, Reshoot, Technical consultation and Content approval for episode events. Shooting dates are never set from construction dates alone."
      />
    </>
  );
};

// ---------------------------------------------------------------------------
// Pending topics & clarifications
// ---------------------------------------------------------------------------
const Pending: React.FC<{ list: EduEpisode[]; onOpen: (id: string) => void }> = ({ list, onOpen }) => {
  const { canEdit, user } = useCommand();
  const ops = useEduOps();
  const [answer, setAnswer] = useState<Record<string, string>>({});
  const [add, setAdd] = useState<Record<string, string>>({});
  const pend = list.filter((e) => e.openClarifications || e.topicStatus !== 'Confirmed');
  const update = (e: EduEpisode, c: EduClarification[], action: string) => ops.saveEdu(e, { clarifications: c }, action);
  return (
    <section className="cc-card">
      <div className="cc-sec-h">
        <h2>
          <MessageSquareText size={18} aria-hidden /> Pending Topics & Clarifications
        </h2>
        <span className="cc-dim">
          {list.reduce((s, e) => s + e.openClarifications, 0)} open items · {list.filter((e) => e.topicStatus !== 'Confirmed').length} topics not yet confirmed
        </span>
      </div>
      <div className="ed-pend">
        {pend.map((e) => (
          <article key={e.id} className="ed-pend-c">
            <div className="ed-tsc-h">
              <button type="button" className="pc-link" onClick={() => onOpen(e.id)}>
                <b>{e.code}</b> {e.title}
              </button>
              <span className={`ed-ts ${e.topicStatus.replace(/\s/g, '').toLowerCase()}`}>{e.topicStatus}</span>
            </div>
            <p className="cc-dim">Technical resource: {e.techPerson || (e.techSuggested ? `suggested ${e.techSuggested}` : 'not assigned')}</p>
            <ul className="ed-clar">
              {e.clarifications.map((c) => (
                <li key={c.id} className={c.status === 'Open' ? 'open' : 'done'}>
                  {c.status === 'Open' ? <Circle size={14} aria-hidden /> : <CheckCircle2 size={14} aria-hidden />} {c.text}
                  {c.answer && (
                    <div className="cc-dim">
                      Answer: {c.answer}
                      {c.answeredBy ? ` — ${c.answeredBy}` : ''}
                    </div>
                  )}
                  {canEdit && c.status === 'Open' && (
                    <div className="ed-ans">
                      <input className="cv-input" placeholder="Answer / clarification" aria-label={`Answer ${e.code} ${c.id}`} value={answer[e.id + c.id] || ''} onChange={(x) => setAnswer({ ...answer, [e.id + c.id]: x.target.value })} />
                      <button
                        type="button"
                        className="cc-btn sm primary"
                        disabled={!(answer[e.id + c.id] || '').trim()}
                        onClick={() =>
                          update(
                            e,
                            e.clarifications.map((x) => (x.id === c.id ? { ...x, status: 'Answered', answer: answer[e.id + c.id].trim(), answeredBy: user.name, answeredAt: nowIso() } : x)),
                            `Clarification answered: ${c.text}`
                          )
                        }
                      >
                        Answer
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {canEdit && (
              <div className="ed-ans">
                <input className="cv-input" placeholder="Add a clarification or decision needed" aria-label={`Add clarification ${e.code}`} value={add[e.id] || ''} onChange={(x) => setAdd({ ...add, [e.id]: x.target.value })} />
                <button
                  type="button"
                  className="cc-btn sm"
                  disabled={!(add[e.id] || '').trim()}
                  onClick={async () => {
                    await update(e, [...e.clarifications, { id: `c${Date.now().toString(36)}`, text: add[e.id].trim(), status: 'Open' }], `Clarification added: ${add[e.id].trim()}`);
                    setAdd({ ...add, [e.id]: '' });
                  }}
                >
                  Add
                </button>
                {e.topicStatus !== 'Confirmed' && !e.openClarifications && (
                  <button type="button" className="cc-btn sm ok" onClick={() => ops.saveEdu(e, { topicStatus: 'Confirmed' }, 'Topic confirmed')}>
                    Confirm topic
                  </button>
                )}
              </div>
            )}
          </article>
        ))}
        {!pend.length && <p className="pc-empty">Every topic is confirmed and no clarifications are open.</p>}
      </div>
    </section>
  );
};

// ---------------------------------------------------------------------------
// Educational Content Production Report (print / PDF)
// ---------------------------------------------------------------------------
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export function eduReportHtml(list: EduEpisode[], today: string, logo: string): string {
  const r = eduReport(list, today);
  const d = (x?: { start: string; end: string }) => (x ? when(x) : '—');
  const tr = (cells: string[]) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;
  const table = (head: string[], rows: string[], empty: string) =>
    rows.length ? `<table class="t"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>` : `<p class="dim">${empty}</p>`;
  const dot = (e: EduEpisode) => `<span class="dot" style="background:${EDU_LIGHT[e.light].color}"></span>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>CONVENGERS Educational Content Production Report — ${esc(fmtDate(today))}</title>
<style>
@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0}
body{font-family:Inter,'Segoe UI',Arial,sans-serif;color:#1f2937;font-size:11px;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.sheet{width:100%;border-collapse:collapse}.sheet>thead td{height:12mm}.sheet>tfoot td{height:15mm}.sheet>tbody>tr>td{padding:0 14mm}
.foot{position:fixed;left:14mm;right:14mm;bottom:6mm;display:flex;justify-content:space-between;border-top:1px solid #e5e7eb;padding-top:5px;font-size:9px;color:#6b7280}
.band{display:flex;align-items:center;gap:14px;background:#1e1b4b;color:#fff;border-radius:14px;padding:14px 18px}
.band img{width:60px;height:60px;border-radius:12px;object-fit:cover;border:2px solid rgba(255,255,255,.25)}
.brand{font-size:10px;font-weight:800;letter-spacing:.22em;color:#c4b5fd}.band h1{margin:2px 0 0;font-size:20px}.band p{margin:2px 0 0;color:#d1d5ee}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0}
.tile{border:1px solid #e5e7eb;border-top:3px solid #7026c8;border-radius:10px;padding:7px 10px}.tile b{display:block;font-size:20px;color:#1e1b4b}.tile span{font-size:10px;font-weight:700;text-transform:uppercase;color:#374151}
h2{font-size:12.5px;margin:16px 0 6px;color:#1e1b4b;border-bottom:2px solid #1e1b4b;padding-bottom:3px}
table.t{width:100%;border-collapse:collapse}table.t th{background:#1e1b4b;color:#fff;font-size:9px;text-transform:uppercase;letter-spacing:.04em;text-align:left;padding:5px}
table.t td{border-bottom:1px solid #e5e7eb;padding:5px;vertical-align:top}table.t tr{break-inside:avoid}table.t tbody tr:nth-child(even) td{background:#fafafc}
.dim{color:#6b7280}.dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px}
.bar{display:inline-block;width:40px;height:5px;background:#e5e7eb;border-radius:9px;overflow:hidden;vertical-align:middle;margin-right:4px}.bar i{display:block;height:100%;background:#7026c8}
ul{margin:4px 0;padding-left:16px}
</style></head><body>
<div class="foot"><span>CONVENGERS Bahay Build · Educational Content Production Report</span><span>Generated ${esc(new Date().toLocaleString('en-US'))}</span></div>
<table class="sheet"><thead><tr><td></td></tr></thead><tfoot><tr><td></td></tr></tfoot><tbody><tr><td>
<div class="band"><img src="${esc(logo)}" alt="CONVENGERS"><div><div class="brand">CONVENGERS · BAHAY BUILD</div><h1>Educational Content Production Report</h1><p>As of ${esc(fmtDate(today))} · Episodes 1–24</p></div></div>
<div class="tiles">
<div class="tile"><b>${r.k.total}</b><span>Total episodes</span></div><div class="tile"><b>${r.k.completed}</b><span>Completed</span></div><div class="tile"><b>${r.k.ready}</b><span>Ready for production</span></div><div class="tile"><b>${r.k.scheduled}</b><span>Scheduled</span></div>
<div class="tile"><b>${r.k.confirmedTopics}</b><span>Confirmed topics</span></div><div class="tile"><b>${r.k.pendingClarification}</b><span>Pending clarification</span></div><div class="tile"><b>${r.k.timeSensitive}</b><span>Time-sensitive</span></div><div class="tile"><b>${r.k.overdue}</b><span>Overdue requirements</span></div>
</div>
<p>Average readiness <b>${r.k.readiness}%</b> — content ${r.k.content}%, production ${r.k.production}%, post-production ${r.k.post}%.</p>
<h2>Episode progress</h2>
${table(['Episode', 'Title', 'Topic', 'Class', 'Status', 'Readiness'], list.map((e) => tr([`${dot(e)}<b>${esc(e.code)}</b>`, `${esc(e.title)}<div class="dim">${esc(e.filmTitle)}</div>`, esc(e.topicStatus), e.classification === 'time' ? 'Time-sensitive' : 'Flexible', esc(e.status), `<span class="bar"><i style="width:${e.readiness.pct}%"></i></span>${e.readiness.pct}%`])), '')}
<h2>Delayed or missed shooting opportunities</h2>
${table(['Episode', 'Construction activity', 'Window', 'Status'], r.missed.map((e) => tr([`<b>${esc(e.code)}</b> ${esc(e.title)}`, esc(e.milestones.map((m) => m.name).join('; ') || '—'), esc(d(e.window)), `${esc(e.depStatus)}<div class="dim">${esc(e.reason)}</div>`])), 'None.')}
<h2>Time-sensitive episodes &amp; construction-dependent requirements</h2>
${table(['Episode', 'Construction activity', 'Window', 'What to film', 'Dependency'], r.timeSensitive.map((e) => tr([`<b>${esc(e.code)}</b> ${esc(e.title)}`, esc(e.milestones.map((m) => m.name).join('; ') || 'Not linked'), esc(d(e.window)), esc(e.capture || '—'), esc(e.depStatus)])), 'None.')}
<h2>Upcoming shooting schedules</h2>
${table(['Episode', 'Date', 'Confirmed', 'Characters', 'Director'], r.upcoming.map((e) => tr([`<b>${esc(e.code)}</b> ${esc(e.title)}`, esc(d(e.confirmed || e.proposed || e.target)), e.confirmed ? 'Yes' : 'No', esc(e.cast.map((c) => c.name).join(', ') || '—'), esc(e.director || '—')])), 'No upcoming shooting dates.')}
<h2>Pending technical clarifications</h2>
${table(['Episode', 'Item', 'Assigned to'], r.clarifications.map(({ e, c }) => tr([`<b>${esc(e.code)}</b>`, esc(c.text), esc(c.assignedTo || e.techPerson || '—')])), 'None.')}
<h2>Character availability</h2>
${table(['Character', 'Episodes', 'Available', 'Pending', 'Unavailable'], r.characters.map((c) => tr([`<b>${esc(c.name)}</b>${c.actor ? `<div class="dim">${esc(c.actor)}</div>` : ''}`, esc(c.episodes.join(', ')), String(c.available), String(c.pending), String(c.unavailable)])), 'No characters assigned.')}
<h2>Production accomplishments</h2>
${r.accomplishments.length ? `<ul>${r.accomplishments.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : '<p class="dim">No completed production steps recorded yet.</p>'}
</td></tr></tbody></table>
<script>window.onload=function(){setTimeout(function(){window.print()},300)}</script>
</body></html>`;
}
export function printEduReport(list: EduEpisode[], today: string): void {
  const w = window.open('', '_blank');
  if (!w) return void alert('Allow pop-ups for this site to print the report.');
  w.document.open();
  w.document.write(eduReportHtml(list, today, new URL(LOGO_SVG, window.location.href).href));
  w.document.close();
}

