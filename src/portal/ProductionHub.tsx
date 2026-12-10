/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * PRODUCTION & CONTENT (client portal) — one page for the production workstream:
 *   1. Upcoming shoots and the characters involved (announcement)
 *   2. Production & Content Calendar
 *   3. Production & construction alignment (opens on demand)
 *   4. Educational episode library (opens on demand)
 *
 * Replaces the three separate portal pages (calendar, production, edu); their
 * old addresses open this page at the matching section. Everything shown comes
 * from the published production record — nothing is estimated here.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clapperboard, BookOpen, Link2, Megaphone, MapPin, Mail } from 'lucide-react';
import type { User } from '../types/index.ts';
import type { PortalRecord } from '../domain/portal.ts';
import { castAnnouncements, type PortalProduction } from '../domain/productionAlignment.ts';
import { fmtRange } from '../domain/dates.ts';
import { audienceOf } from '../auth/roles.ts';
import { useStore } from '../firebase/useStore.ts';
import { productionPortalStore } from '../firebase/opsStores.ts';
import { CalendarPage } from './ProductionCalendar.tsx';
import { ProductionAlignmentPage } from './ProductionAlignment.tsx';
import { EducationalPortal } from './EducationalPortal.tsx';
import './productionHub.css';

export type HubSection = 'upcoming' | 'calendar' | 'alignment' | 'library';
export const HUB_SECTIONS: HubSection[] = ['upcoming', 'calendar', 'alignment', 'library'];

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Upcoming shoots and who is involved — from the published production record. */
export const CastAnnouncement: React.FC<{ data?: PortalProduction; days?: number; limit?: number; onMore?: () => void }> = ({ data, days = 60, limit, onMore }) => {
  const list = useMemo(() => (data ? castAnnouncements(data, days) : []), [data, days]);
  const shown = limit ? list.slice(0, limit) : list;
  return (
    <section id="ph-upcoming" className="ph-card ph-ann" aria-label="Upcoming shoots and characters involved">
      <div className="ph-sec-h">
        <h2>
          <Megaphone size={18} aria-hidden /> Upcoming shoots &amp; characters involved
        </h2>
        <span className="ph-dim">Next {days} days</span>
      </div>
      {!data ? (
        <p className="ph-dim">The production schedule has not been published yet.</p>
      ) : !shown.length ? (
        <p className="ph-dim">No shoots are scheduled in the next {days} days.</p>
      ) : (
        <ul className="ph-ann-list">
          {shown.map((a) => {
            const d = new Date(`${a.start}T00:00:00`);
            return (
              <li key={a.episode.id} className={a.confirmed ? 'ok' : ''}>
                <div className="ph-date" aria-hidden>
                  <b>{d.getDate()}</b>
                  <span>{MON[d.getMonth()]}</span>
                </div>
                <div className="ph-ann-body">
                  <div className="ph-ann-t">
                    <b>{a.episode.code}</b> {a.episode.title}
                  </div>
                  {a.episode.topic && <div className="ph-dim">{a.episode.topic}</div>}
                  <div className="ph-ann-meta">
                    <span className={`ph-chip ${a.confirmed ? 'ok' : 'tent'}`}>{a.confirmed ? 'Shoot confirmed' : 'Tentative date'}</span>
                    <span>{fmtRange(a.start, a.end)}</span>
                    <span className="ph-dim">{a.daysLeft === 0 ? 'today' : a.daysLeft === 1 ? 'tomorrow' : `in ${a.daysLeft} days`}</span>
                    {a.episode.location && (
                      <span className="ph-dim">
                        <MapPin size={12} aria-hidden /> {a.episode.location}
                      </span>
                    )}
                  </div>
                  <div className="ph-cast" aria-label="Characters involved">
                    {a.cast.length ? (
                      a.cast.map((c) => (
                        <span key={c.name} className="ph-person">
                          <b>{c.name}</b>
                          {c.actor && <em>{c.actor}</em>}
                        </span>
                      ))
                    ) : (
                      <span className="ph-dim">Characters to be announced</span>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {limit && list.length > limit && onMore && (
        <button type="button" className="ph-more-link" onClick={onMore}>
          See all {list.length} upcoming shoots
        </button>
      )}
      <p className="ph-foot">
        <Mail size={13} aria-hidden /> The cast of each confirmed shoot receives email reminders 30, 14, 7 and 3 days before the shoot. Tentative dates may still change.
      </p>
    </section>
  );
};

/** The published production record (signed-in viewers without the full list load it themselves). */
export function usePublishedProduction(user: User, fullItems?: PortalRecord[]): PortalProduction | undefined {
  const audience = audienceOf(user);
  const signedIn = audience === 'external' || audience === 'internal';
  const own = useStore(productionPortalStore, signedIn && !fullItems);
  const rec = (fullItems || own.items).filter((r) => r.kind === 'production').sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  return rec?.content as PortalProduction | undefined;
}

export const ProductionHub: React.FC<{
  user: User;
  events: PortalRecord[];
  fullItems?: PortalRecord[];
  onLogin?: () => void;
  go: (t: string, p?: string) => void;
  focus?: string;
  compact?: boolean;
}> = ({ user, events, fullItems, onLogin, go, focus, compact }) => {
  const audience = audienceOf(user);
  const data = usePublishedProduction(user, fullItems);
  const [open, setOpen] = useState<Record<string, boolean>>({ alignment: focus === 'alignment', library: focus === 'library' });
  useEffect(() => {
    if (focus === 'alignment' || focus === 'library') setOpen((o) => ({ ...o, [focus]: true }));
    if (focus && HUB_SECTIONS.includes(focus as HubSection)) {
      const t = window.setTimeout(() => document.getElementById(`ph-${focus}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
      return () => window.clearTimeout(t);
    }
  }, [focus]);
  const jump = (s: HubSection) => {
    if (s === 'alignment' || s === 'library') setOpen((o) => ({ ...o, [s]: true }));
    go('production', s);
    window.setTimeout(() => document.getElementById(`ph-${s}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
  };
  const toggle = (s: 'alignment' | 'library') => (e: React.SyntheticEvent<HTMLDetailsElement>) => {
    const isOpen = (e.currentTarget as HTMLDetailsElement).open;
    setOpen((o) => (o[s] === isOpen ? o : { ...o, [s]: isOpen }));
  };
  return (
    <div className="ph">
      <header className="ph-head">
        <div>
          <h1>Production &amp; Content</h1>
          <p>Upcoming shoots and the characters involved, the production calendar, how filming lines up with construction, and the educational episode library.</p>
        </div>
        <nav className="ph-jump" aria-label="Sections on this page">
          <button type="button" onClick={() => jump('upcoming')}>
            <Megaphone size={14} aria-hidden /> Upcoming shoots
          </button>
          <button type="button" onClick={() => jump('calendar')}>
            <CalendarDays size={14} aria-hidden /> Calendar
          </button>
          <button type="button" onClick={() => jump('alignment')}>
            <Link2 size={14} aria-hidden /> Construction alignment
          </button>
          <button type="button" onClick={() => jump('library')}>
            <BookOpen size={14} aria-hidden /> Episode library
          </button>
        </nav>
      </header>

      <CastAnnouncement data={data} />

      <section id="ph-calendar" className="ph-block" aria-label="Production and content calendar">
        <CalendarPage events={events} user={user} fullItems={fullItems} onLogin={onLogin} />
      </section>

      <details id="ph-alignment" className="ph-more" open={!!open.alignment} onToggle={toggle('alignment')}>
        <summary>
          <Clapperboard size={18} aria-hidden />
          <span>
            <b>Production &amp; construction alignment</b>
            <em>Which episodes depend on construction milestones, readiness and schedule changes</em>
          </span>
        </summary>
        {open.alignment && <ProductionAlignmentPage audience={audience} fullItems={fullItems} onLogin={onLogin} compact={compact} />}
      </details>

      <details id="ph-library" className="ph-more" open={!!open.library} onToggle={toggle('library')}>
        <summary>
          <BookOpen size={18} aria-hidden />
          <span>
            <b>Educational episodes &amp; learning library</b>
            <em>Every episode's topic, progress and published videos</em>
          </span>
        </summary>
        {open.library && <EducationalPortal user={user} fullItems={fullItems} onLogin={onLogin} go={(t) => (t === 'calendar' ? jump('calendar') : go(t))} />}
      </details>
    </div>
  );
};
