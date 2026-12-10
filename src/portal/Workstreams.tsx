/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client home — both workstreams at a glance:
 *   Construction: progress vs plan, schedule status, milestones, latest weekly report, newest photos
 *   Production & content: episodes completed, next shoot and the characters involved, confirmed shoots
 *   Coming up: the next dates across both workstreams in one list
 * Published records only (status snapshot, reports, photos, production record).
 */

import React, { useMemo } from 'react';
import { ArrowRight, CalendarClock, Clapperboard, FileText, HardHat, Images } from 'lucide-react';
import type { PortalRecord, PortalSnapshot } from '../domain/portal.ts';
import type { PortalProduction } from '../domain/productionAlignment.ts';
import { comingUp, productionSummary } from '../domain/clientOverview.ts';
import { fmtDate, fmtRange, todayIso } from '../domain/dates.ts';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const Workstreams: React.FC<{
  snap: PortalSnapshot;
  status: { label: string; tone: string };
  forecast?: string;
  ring?: React.ReactNode;
  completionNote?: string;
  statusNote?: string;
  reports: PortalRecord[];
  photos?: PortalRecord[];
  events?: PortalRecord[];
  portalItems?: PortalRecord[];
  go: (t: string, p?: string) => void;
}> = ({ snap, status, forecast, ring, completionNote, statusNote, reports, photos, events = [], portalItems = [], go }) => {
  const today = todayIso();
  const prod = useMemo(
    () => portalItems.filter((r) => r.kind === 'production').sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0]?.content as PortalProduction | undefined,
    [portalItems],
  );
  const ps = useMemo(() => productionSummary(prod, today), [prod, today]);
  const coming = useMemo(() => comingUp(snap, prod, today), [snap, prod, today]);
  const weekly = reports.filter((r) => r.content?.type === 'weekly').sort((a, b) => (b.periodEnd || '').localeCompare(a.periodEnd || ''))[0];
  const msDone = snap.milestones.filter((m) => m.status === 'Completed').length;

  return (
    <section className="cx-ws" aria-label="Both workstreams at a glance">
      <div className="cx-card cx-ws-col con">
        <h2 className="cx-ws-h">
          <HardHat size={18} aria-hidden /> Construction
          <span className={`cx-ws-pill ${status.tone}`}>{status.label}</span>
        </h2>
        <div className="cx-ws-top">
          {ring}
          <div>
            <div className="cx-ws-big">{snap.actualPct.toFixed(1)}%</div>
            <p className="cx-muted">
              of the construction work is complete. The plan for {fmtDate(snap.asOf)} is {snap.plannedPct.toFixed(1)}% (marked on the ring).
            </p>
            {statusNote && <p className="cx-muted">{statusNote}</p>}
          </div>
        </div>
        <div className="cx-ws-kpis">
          <div>
            <b>
              {msDone}/{snap.milestones.length}
            </b>
            <span>milestones done</span>
          </div>
          <div>
            <b className="sm">{forecast ? fmtDate(forecast) : 'Pending update'}</b>
            <span>estimated completion</span>
          </div>
        </div>
        {completionNote && <p className="cx-muted cx-ws-note">{completionNote}</p>}
        <div className="cx-ws-row">
          <FileText size={16} aria-hidden />
          {weekly ? (
            <button type="button" className="cx-ws-link" onClick={() => go('weekly', weekly.id)}>
              <b>Latest weekly report</b>
              <span>{weekly.periodStart && weekly.periodEnd ? fmtRange(weekly.periodStart, weekly.periodEnd) : weekly.title}</span>
            </button>
          ) : (
            <span className="cx-muted">No weekly report has been published yet.</span>
          )}
        </div>
        <div className="cx-ws-links">
          <button type="button" className="cx-link" onClick={() => go('progress')}>
            Construction progress <ArrowRight size={14} aria-hidden />
          </button>
          <button type="button" className="cx-link" onClick={() => go('gallery')}>
            <Images size={14} aria-hidden /> Progress gallery
          </button>
        </div>
      </div>

      <div className="cx-card cx-ws-col prod">
        <h2 className="cx-ws-h">
          <Clapperboard size={18} aria-hidden /> Production &amp; content
        </h2>
        {!ps ? (
          <p className="cx-muted">The production schedule has not been published yet.</p>
        ) : (
          <>
            <div className="cx-ws-kpis">
              <div>
                <b>
                  {ps.completed}/{ps.total}
                </b>
                <span>episodes filmed</span>
              </div>
              <div>
                <b>{ps.confirmed}</b>
                <span>confirmed shoots (60 days)</span>
              </div>
              <div>
                <b>{ps.released}</b>
                <span>episodes released</span>
              </div>
            </div>
            <div className="cx-ws-row">
              <CalendarClock size={16} aria-hidden />
              {ps.next ? (
                <button type="button" className="cx-ws-link" onClick={() => go('production', 'upcoming')}>
                  <b>
                    Next shoot: {ps.next.episode.code} — {ps.next.episode.title}
                  </b>
                  <span>
                    {fmtRange(ps.next.start, ps.next.end)} · {ps.next.confirmed ? 'confirmed' : 'tentative date'}
                    {ps.next.cast.length ? ` · ${ps.next.cast.map((c) => (c.actor ? `${c.name} (${c.actor})` : c.name)).join(', ')}` : ''}
                  </span>
                </button>
              ) : (
                <span className="cx-muted">No shoots are scheduled in the next 60 days.</span>
              )}
            </div>
          </>
        )}
        <div className="cx-ws-links">
          <button type="button" className="cx-link" onClick={() => go('production')}>
            Production &amp; content calendar <ArrowRight size={14} aria-hidden />
          </button>
          <button type="button" className="cx-link" onClick={() => go('production', 'library')}>
            Episode library
          </button>
        </div>
      </div>

      <div className="cx-card cx-ws-next">
        <h2 className="cx-h2">
          <CalendarClock size={16} aria-hidden /> Coming up in both workstreams
        </h2>
        {coming.length ? (
          <ul className="cx-ws-list">
            {coming.map((c, i) => {
              const d = new Date(`${c.date}T00:00:00`);
              return (
                <li key={`${c.stream}:${c.title}:${i}`} className={c.stream}>
                  <span className="cx-ws-date" aria-hidden>
                    <b>{d.getDate()}</b>
                    {MON[d.getMonth()]}
                  </span>
                  <span className="cx-ws-what">
                    <span className="cx-ws-tag">{c.stream === 'construction' ? `Construction · ${c.kind}` : 'Production · Shoot'}</span>
                    <b>{c.title}</b>
                    <span className="cx-muted">
                      {c.end && c.end !== c.date ? fmtRange(c.date, c.end) : fmtDate(c.date)}
                      {c.tentative ? ' · not yet confirmed' : ' · confirmed'}
                      {c.detail ? ` · ${c.detail}` : ''}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="cx-muted">Nothing is scheduled in the next 45 days.</p>
        )}
      </div>
    </section>
  );
};
