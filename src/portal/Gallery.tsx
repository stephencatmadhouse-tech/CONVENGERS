/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client portal — PROGRESS GALLERY. Published progress photographs plus the photos attached to
 * published production / educational events and the photos of published weekly reports (published
 * with the report by a manager — never automatically on upload). Filters: construction phase (journey stage), month,
 * category and project activity. Before & after: the earliest and latest published photo of each stage.
 * Nothing is generated: every image is a published record.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Columns2, LayoutGrid, X } from 'lucide-react';
import type { PortalRecord, PortalSnapshot } from '../domain/portal.ts';
import { productionCategoryOf } from '../domain/productionCalendar.ts';
import { fmtDate, monthLabel } from '../domain/dates.ts';
import { SecureImg } from '../drive/SecureMedia.tsx';
import { Empty } from './portalUi.tsx';

export interface GalleryPhoto {
  id: string;
  url: string;
  title: string;
  date: string;
  category: string;
  caption?: string;
  stageId?: string;
  activity?: string;
}

const PRODUCTION_CAT = 'Educational & production';
const WEEKLY_CAT = 'Weekly site photos';

/** Every published photo, newest first. */
export function galleryPhotos(photos: PortalRecord[], events: PortalRecord[], snap?: PortalSnapshot, reports: PortalRecord[] = []): GalleryPhoto[] {
  const stages = snap?.journey?.stages || [];
  const stageOf = (d: string, explicit?: string) =>
    explicit || stages.find((s) => s.start && s.finish && d >= s.start && d <= (s.actualFinish || s.finish))?.id;
  const out: GalleryPhoto[] = photos
    .filter((p) => p.content?.url)
    .map((p) => ({
      id: p.id,
      url: p.content.url,
      title: p.title,
      date: p.content.date || p.publishedAt.slice(0, 10),
      category: p.content.category || 'Site progress',
      ...(p.content.caption ? { caption: p.content.caption } : {}),
      ...(stageOf(p.content.date || '', p.content.stageId) ? { stageId: stageOf(p.content.date || '', p.content.stageId) } : {}),
      ...(p.content.activity ? { activity: p.content.activity } : {}),
    }));
  events
    .filter((r) => r.kind === 'event' && productionCategoryOf({ category: r.content?.category, type: 'Other' }) && r.content?.status !== 'Cancelled')
    .forEach((r) =>
      (r.content?.photos || []).forEach((ph: { url: string; caption?: string }, i: number) =>
        ph?.url
          ? out.push({ id: `${r.id}:${i}`, url: ph.url, title: r.content.title || r.title, date: r.content.start, category: PRODUCTION_CAT, ...(ph.caption ? { caption: ph.caption } : {}) })
          : null
      )
    );
  // Weekly report photos (the same Drive photo published twice is shown once)
  const seen = new Set(out.map((p) => p.url));
  reports
    .filter((r) => r.kind === 'report' && r.content?.type === 'weekly')
    .forEach((r) =>
      (r.content?.photos || []).forEach((ph: { fileId: string; url: string; caption?: string; date: string; activity?: string }, i: number) => {
        if (!ph?.url || seen.has(ph.url)) return;
        seen.add(ph.url);
        const st = stageOf(ph.date || '');
        out.push({
          id: `${r.id}:${i}`,
          url: ph.url,
          title: ph.activity || r.content.title || r.title,
          date: ph.date || r.content.periodEnd,
          category: WEEKLY_CAT,
          ...(ph.caption ? { caption: ph.caption } : {}),
          ...(st ? { stageId: st } : {}),
          ...(ph.activity ? { activity: ph.activity } : {}),
        });
      })
    );
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

export const ProgressGallery: React.FC<{ photos: PortalRecord[]; events?: PortalRecord[]; snap?: PortalSnapshot; reports?: PortalRecord[] }> = ({ photos, events = [], snap, reports = [] }) => {
  const all = useMemo(() => galleryPhotos(photos, events, snap, reports), [photos, events, snap, reports]);
  const stages = useMemo(() => [...(snap?.journey?.stages || [])].sort((a, b) => a.index - b.index), [snap]);
  const stageName = new Map(stages.map((s) => [s.id, s.name]));
  const [stage, setStage] = useState('');
  const [month, setMonth] = useState('');
  const [cat, setCat] = useState('');
  const [act, setAct] = useState('');
  const [mode, setMode] = useState<'grid' | 'compare'>('grid');
  const [open, setOpen] = useState<number | null>(null);
  const months = [...new Set(all.map((p) => p.date.slice(0, 7)))];
  const cats = [...new Set(all.map((p) => p.category))].sort();
  const acts = [...new Set(all.map((p) => p.activity).filter(Boolean) as string[])].sort();
  const shown = all.filter((p) => (!stage || p.stageId === stage) && (!month || p.date.startsWith(month)) && (!cat || p.category === cat) && (!act || p.activity === act));
  const pairs = stages
    .map((s) => {
      const ps = all.filter((p) => p.stageId === s.id && p.category !== PRODUCTION_CAT).sort((a, b) => a.date.localeCompare(b.date));
      return ps.length >= 2 && ps[0].date !== ps[ps.length - 1].date ? { stage: s, before: ps[0], after: ps[ps.length - 1] } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  const byMonth = new Map<string, GalleryPhoto[]>();
  shown.forEach((p) => byMonth.set(p.date.slice(0, 7), [...(byMonth.get(p.date.slice(0, 7)) || []), p]));
  const idx = (p: GalleryPhoto) => shown.indexOf(p);
  const filtered = !!(stage || month || cat || act);

  return (
    <div className="cx">
      <header className="cx-pagehead">
        <h1 className="cx-title">Progress Gallery</h1>
        <p className="cx-muted">Approved photographs of the site, completed work, milestones and production. Select a photo to enlarge it.</p>
        <div className="cx-tabs" role="tablist" aria-label="Gallery view">
          <button type="button" role="tab" aria-selected={mode === 'grid'} className={mode === 'grid' ? 'on' : ''} onClick={() => setMode('grid')}>
            <LayoutGrid size={14} aria-hidden /> All photos
          </button>
          <button type="button" role="tab" aria-selected={mode === 'compare'} className={mode === 'compare' ? 'on' : ''} onClick={() => setMode('compare')}>
            <Columns2 size={14} aria-hidden /> Before &amp; after
          </button>
        </div>
      </header>

      {mode === 'compare' ? (
        pairs.length ? (
          pairs.map(({ stage: s, before, after }) => (
            <section key={s.id} className="cx-card">
              <h2 className="cx-h2">{s.name}</h2>
              <div className="gl-pair">
                {[before, after].map((p, i) => (
                  <figure key={p.id}>
                    <span className="gl-tag">{i ? 'Latest' : 'Earliest'}</span>
                    <SecureImg src={p.url} alt={p.title} loading="lazy" />
                    <figcaption>
                      <b>{p.title}</b> · {fmtDate(p.date)}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          ))
        ) : (
          <Empty>Before-and-after comparisons appear once at least two photographs, taken on different dates, are published for the same construction stage.</Empty>
        )
      ) : (
        <>
          {all.length > 0 && (
            <div className="gl-filters">
              {stages.length > 0 && (
                <select className="pt-select" aria-label="Construction phase" value={stage} onChange={(e) => setStage(e.target.value)}>
                  <option value="">All construction phases</option>
                  {stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
              <select className="pt-select" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)}>
                <option value="">All dates</option>
                {months.map((m) => (
                  <option key={m} value={m}>
                    {monthLabel(m)}
                  </option>
                ))}
              </select>
              <select className="pt-select" aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)}>
                <option value="">All categories</option>
                {cats.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              {acts.length > 0 && (
                <select className="pt-select" aria-label="Project activity" value={act} onChange={(e) => setAct(e.target.value)}>
                  <option value="">All activities</option>
                  {acts.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              )}
              {filtered && (
                <button type="button" className="pt-btn sm" onClick={() => (setStage(''), setMonth(''), setCat(''), setAct(''))}>
                  Clear filters
                </button>
              )}
              <span className="cx-muted">
                {shown.length} {shown.length === 1 ? 'photo' : 'photos'}
              </span>
            </div>
          )}
          {shown.length ? (
            [...byMonth.entries()].map(([m, ps]) => (
              <section key={m} className="cx-card">
                <h2 className="cx-h2">{monthLabel(m)}</h2>
                <div className="pt-gallery">
                  {ps.map((p) => (
                    <button key={p.id} type="button" className="pt-photo" onClick={() => setOpen(idx(p))}>
                      <SecureImg src={p.url} alt={p.title} loading="lazy" />
                      <div>
                        <b>{p.title}</b>
                        <div className="pt-small" style={{ margin: 0 }}>
                          {fmtDate(p.date)} · {p.category}
                          {p.stageId && stageName.get(p.stageId) ? ` · ${stageName.get(p.stageId)}` : ''}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            ))
          ) : (
            <Empty>{all.length ? 'No photographs match these filters.' : 'No approved progress photographs have been published yet.'}</Empty>
          )}
        </>
      )}
      {open !== null && shown[open] && <Lightbox photos={shown} index={open} onIndex={setOpen} stageName={stageName} />}
    </div>
  );
};

const Lightbox: React.FC<{ photos: GalleryPhoto[]; index: number; onIndex: (i: number | null) => void; stageName: Map<string, string> }> = ({ photos, index, onIndex, stageName }) => {
  const p = photos[index];
  const go = (d: number) => onIndex((index + d + photos.length) % photos.length);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onIndex(null);
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  return (
    <div className="pt-lightbox gl-lb" role="dialog" aria-modal="true" aria-label={p.title} onClick={(e) => e.target === e.currentTarget && onIndex(null)}>
      <button type="button" className="gl-x" aria-label="Close" onClick={() => onIndex(null)}>
        <X size={22} />
      </button>
      {photos.length > 1 && (
        <button type="button" className="gl-nav prev" aria-label="Previous photo" onClick={() => go(-1)}>
          <ChevronLeft size={28} />
        </button>
      )}
      <SecureImg src={p.url} alt={p.title} />
      {photos.length > 1 && (
        <button type="button" className="gl-nav next" aria-label="Next photo" onClick={() => go(1)}>
          <ChevronRight size={28} />
        </button>
      )}
      <div className="gl-cap">
        <b>{p.title}</b> · {fmtDate(p.date)} · {p.category}
        {p.stageId && stageName.get(p.stageId) ? ` · ${stageName.get(p.stageId)}` : ''}
        {p.caption && <div>{p.caption}</div>}
        <div className="gl-count">
          {index + 1} / {photos.length}
        </div>
      </div>
    </div>
  );
};
