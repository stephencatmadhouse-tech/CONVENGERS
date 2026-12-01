/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client portal — EDUCATIONAL CONTENT (read only). Signed-in stakeholders, owners, executives and
 * talent follow episode progress, upcoming filming requirements, time-sensitive content and approvals.
 * Reads the published production copy only.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, CalendarDays, ExternalLink, HardHat, X } from 'lucide-react';
import type { PortalRecord } from '../domain/portal.ts';
import type { PortalProduction } from '../domain/productionAlignment.ts';
import { EDU_FORMAT, EDU_LIGHT, eduAlerts, type EduEpisode } from '../domain/eduContent.ts';
import { EDU_MEETING } from '../domain/eduSeed.ts';
import { fmtDate, fmtRange, todayIso, diffDays } from '../domain/dates.ts';
import { useStore } from '../firebase/useStore.ts';
import { availabilityStore, productionPortalStore, talentStores } from '../firebase/opsStores.ts';
import { audienceOf } from '../auth/roles.ts';
import type { User } from '../types/index.ts';
import { AlertList, EduKpis, EduLightDot, EduTimeline, ProgressTracker } from '../command/EducationalContent.tsx';
import './educational.css';

const when = (r?: { start: string; end: string }) => (r ? (r.start === r.end ? fmtDate(r.start) : fmtRange(r.start, r.end)) : 'Not set');

export const EducationalPortal: React.FC<{ user: User; fullItems?: PortalRecord[]; onLogin?: () => void; go: (t: string) => void }> = ({ user, fullItems, onLogin, go }) => {
  const audience = audienceOf(user);
  const signedIn = audience === 'external' || audience === 'internal';
  const own = useStore(productionPortalStore, signedIn && !fullItems);
  const rec = (fullItems || own.items).filter((r) => r.kind === 'production').sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  const isTalent = user.role === 'talent' && !!user.email;
  const stores = useMemo(() => (isTalent ? talentStores(user.email) : null), [isTalent, user.email]);
  const myChars = useStore((stores ? stores.characters : availabilityStore) as any, !!stores);
  const [open, setOpen] = useState<EduEpisode | null>(null);
  const list = ((rec?.content as PortalProduction | undefined)?.edu || []) as EduEpisode[];
  const today = todayIso();
  if (!signedIn || !rec || !list.length)
    return (
      <div className="edm">
        <Head />
        <section className="cc-card">
          <p>
            {!signedIn
              ? 'Educational content progress is available to signed-in project stakeholders, the production team and cast.'
              : rec || own.loaded || fullItems
                ? 'The educational content schedule has not been published yet.'
                : 'Loading…'}
          </p>
          {!signedIn && onLogin && audience === 'guest' && (
            <button type="button" className="cc-btn primary" onClick={onLogin}>
              Sign in
            </button>
          )}
        </section>
      </div>
    );
  const mine = new Set(((myChars.items as any[]) || []).map((c) => c.id));
  const myEps = list.filter((e) => e.cast.some((c) => mine.has(c.id)) && e.status !== 'Completed');
  const upcoming = list
    .filter((e) => e.status !== 'Completed' && ((e.confirmed || e.proposed || e.target) && (e.confirmed || e.proposed || e.target)!.end >= today || (e.window && e.window.end >= today)))
    .sort((a, b) => (a.confirmed || a.proposed || a.target || a.window)!.start.localeCompare((b.confirmed || b.proposed || b.target || b.window)!.start))
    .slice(0, 8);
  const ts = list.filter((e) => e.classification === 'time');
  const updates = list
    .flatMap((e) => e.history.filter((h) => /approved|confirmed|completed/i.test(h.action) && diffDays(h.at.slice(0, 10), today) <= 30).map((h) => ({ e, h })))
    .sort((a, b) => b.h.at.localeCompare(a.h.at))
    .slice(0, 8);
  const alerts = eduAlerts(list, today).filter((a) => a.trigger !== 'technical');
  return (
    <div className="edm">
      <Head note={`Published by the production team · updated ${new Date(rec.publishedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}`} />
      {isTalent && (
        <section className="cc-card cc-mine">
          <div className="cc-sec-h">
            <h2>
              <CalendarDays size={18} aria-hidden /> Your episodes
            </h2>
            <button type="button" className="cc-btn sm primary" onClick={() => go('calendar')}>
              Confirm availability
            </button>
          </div>
          {myEps.length ? (
            <ul className="ed-list">
              {myEps.map((e) => (
                <li key={e.id}>
                  <button type="button" className="pc-link" onClick={() => setOpen(e)}>
                    <EduLightDot e={e} /> <b>{e.code}</b> {e.title}
                  </button>
                  <span className="cc-dim">
                    {e.confirmed ? `Shoot confirmed ${when(e.confirmed)}` : e.proposed || e.target ? `Projected ${when(e.proposed || e.target)}` : e.window ? `Construction window ${when(e.window)}` : 'Date not yet set'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pc-empty">No upcoming episodes for your characters.</p>
          )}
        </section>
      )}
      <EduKpis list={list} today={today} />
      <ProgressTracker list={list} onOpen={(id) => setOpen(list.find((e) => e.id === id) || null)} />
      <div className="ed-two">
        <section className="cc-card">
          <div className="cc-sec-h">
            <h2>
              <CalendarDays size={18} aria-hidden /> Upcoming filming requirements
            </h2>
          </div>
          {upcoming.length ? (
            <ul className="ed-list">
              {upcoming.map((e) => (
                <li key={e.id}>
                  <button type="button" className="pc-link" onClick={() => setOpen(e)}>
                    <EduLightDot e={e} /> <b>{e.code}</b> {e.title}
                  </button>
                  <span className="cc-dim">
                    {e.confirmed ? `Confirmed ${when(e.confirmed)}` : e.proposed || e.target ? `Proposed ${when(e.proposed || e.target)}` : `Construction window ${when(e.window)}`}
                    {e.capture ? ` · ${e.capture}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pc-empty">No upcoming filming requirements.</p>
          )}
        </section>
        <section className="cc-card">
          <div className="cc-sec-h">
            <h2>
              <HardHat size={18} aria-hidden /> Time-sensitive content ({ts.length})
            </h2>
          </div>
          <ul className="ed-list">
            {ts.map((e) => (
              <li key={e.id}>
                <button type="button" className="pc-link" onClick={() => setOpen(e)}>
                  <EduLightDot e={e} /> <b>{e.code}</b> {e.title}
                </button>
                <span className="cc-dim">
                  {e.depStatus}
                  {e.milestones.length ? ` · ${e.milestones.map((m) => m.name).join('; ')}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <EduTimeline list={list} today={today} onOpen={(id) => setOpen(list.find((e) => e.id === id) || null)} />
      {alerts.length > 0 && (
        <section className="cc-card">
          <div className="cc-sec-h">
            <h2>Production advisories</h2>
          </div>
          <AlertList alerts={alerts.slice(0, 6)} onOpen={(id) => setOpen(list.find((e) => e.id === id) || null)} />
        </section>
      )}
      <section className="cc-card">
        <div className="cc-sec-h">
          <h2>Production updates & approvals (last 30 days)</h2>
        </div>
        {updates.length ? (
          <ul className="ed-list">
            {updates.map(({ e, h }, i) => (
              <li key={i}>
                <span>
                  <b>{e.code}</b> {e.title} — {h.action}
                </span>
                <span className="cc-dim">{new Date(h.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pc-empty">No approvals or confirmations in the last 30 days.</p>
        )}
      </section>
      {open && <EduDetail e={open} onClose={() => setOpen(null)} />}
    </div>
  );
};

const Head: React.FC<{ note?: string }> = ({ note }) => (
  <header className="ed-head">
    <div>
      <span className="ed-kicker">
        <BookOpen size={14} aria-hidden /> CONVENGERS BAHAY BUILD
      </span>
      <h1>Educational Content</h1>
      <p>Episodes 1–24 — what will be filmed, when, who is involved and which episodes depend on construction progress.{note ? ` ${note}.` : ''}</p>
    </div>
  </header>
);

const EduDetail: React.FC<{ e: EduEpisode; onClose: () => void }> = ({ e, onClose }) => {
  useEffect(() => {
    const k = (ev: KeyboardEvent) => ev.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="pc-mbg" onMouseDown={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div className="pc-modal ed-panel" role="dialog" aria-modal="true" aria-label={`${e.code} ${e.title}`}>
        <div className="pc-modal-h">
          <div>
            <span className="pc-modal-k">
              <span className="ed-no">{e.code}</span> <span className={`ed-cls ${e.classification}`}>{e.classification === 'time' ? 'Time-sensitive' : 'Non-time-sensitive'}</span>{' '}
              <span className="ed-st">{e.status}</span>
            </span>
            <h2>{e.title}</h2>
            <p className="cc-dim">Film title: {e.filmTitle}</p>
          </div>
          <button type="button" className="pc-ib" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <p className={`ed-reason ${e.light}`}>
          <i style={{ background: EDU_LIGHT[e.light].color }} /> {EDU_LIGHT[e.light].label} — {e.reason}
        </p>
        <dl className="ed-dl">
          <dt>Format</dt>
          <dd>
            {EDU_FORMAT[e.format].label} — {EDU_FORMAT[e.format].parts}
          </dd>
          <dt>Topic</dt>
          <dd>
            {e.topic} <span className="cc-dim">({e.topicStatus})</span>
          </dd>
          {e.objective && (
            <>
              <dt>Educational objective</dt>
              <dd>{e.objective}</dd>
            </>
          )}
          <dt>Construction</dt>
          <dd>
            {e.milestones.length ? e.milestones.map((m) => `${m.name} (${fmtRange(m.actualStart || m.start, m.actualFinish || m.finish)})`).join('; ') : e.classification === 'time' ? 'To be linked' : 'Not required'} · {e.depStatus}
          </dd>
          {e.capture && (
            <>
              <dt>What will be filmed</dt>
              <dd>{e.capture}</dd>
            </>
          )}
          <dt>Shooting date</dt>
          <dd>{e.confirmed ? `Confirmed ${when(e.confirmed)}` : e.proposed || e.target ? `Proposed ${when(e.proposed || e.target)}` : 'Not yet set'}</dd>
          <dt>Characters</dt>
          <dd>{e.cast.length ? e.cast.map((c) => `${c.name}${c.actor ? ` (${c.actor})` : ''}`).join(', ') : 'To be assigned'}</dd>
          <dt>Director</dt>
          <dd>{e.director || 'To be assigned'}</dd>
          <dt>Readiness</dt>
          <dd>
            {e.readiness.pct}% · content {e.readiness.content}% · production {e.readiness.production}% · post {e.readiness.post}%
          </dd>
          <dt>Content approval</dt>
          <dd>{e.contentApproval}</dd>
        </dl>
        <h4>Meeting notes ({EDU_MEETING})</h4>
        <ul className="ed-points">
          {e.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        {e.references.length > 0 && (
          <>
            <h4>Reference videos</h4>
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
      </div>
    </div>
  );
};
