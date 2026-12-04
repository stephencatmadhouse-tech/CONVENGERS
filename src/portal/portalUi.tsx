/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared client-portal building blocks (status pills, bars, empty states, photo grid).
 */

import React, { useState } from 'react';
import type { PortalRecord } from '../domain/portal.ts';
import { fmtDate } from '../domain/dates.ts';
import { SecureImg } from '../drive/SecureMedia.tsx';

export const ITEM_STATUS: Record<string, string> = {
  Completed: '#22A06B',
  'In progress': '#7026C8',
  'In Progress': '#7026C8',
  Upcoming: '#6B6E80',
  'Schedule Update Required': '#D97706',
  'Behind schedule': '#E5484D',
  Scheduled: '#777777',
  'On hold': '#777777',
  Target: '#777777',
  Confirmed: '#22A06B',
  Tentative: '#F5A623',
  'At risk': '#E5484D',
  Ongoing: '#7026C8',
  'Not Started': '#6B6E80',
  'On Hold': '#B7791F',
  'Behind Schedule': '#D97706',
};

/** Plain-language client labels for stored statuses. */
export const CLIENT_LABEL: Record<string, string> = {
  'In Progress': 'Ongoing',
  'In progress': 'Ongoing',
  Upcoming: 'Not Started',
  'Schedule Update Required': 'Behind Schedule',
};


export const Pill: React.FC<{ label: string }> = ({ label }) => {
  const shown = CLIENT_LABEL[label] || label;
  const c = ITEM_STATUS[shown] || ITEM_STATUS[label] || '#777777';
  return (
    <span className="pt-pill" style={{ color: c, borderColor: c }}>
      {shown}
    </span>
  );
};

export const Bar: React.FC<{ value: number; planned?: number }> = ({ value, planned }) => (
  <div className="pt-bar" title={`Actual ${Math.round(value)}%${planned !== undefined ? ` · planned ${Math.round(planned)}%` : ''}`}>
    <b style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    {planned !== undefined && <i style={{ left: `calc(${Math.max(0, Math.min(100, planned))}% - 1px)` }} />}
  </div>
);

export const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="pt-empty">{children}</div>;


export const PhotoGrid: React.FC<{ photos: PortalRecord[] }> = ({ photos }) => {
  const [open, setOpen] = useState<PortalRecord | null>(null);
  return (
    <>
      <div className="pt-gallery">
        {photos.map((p) => (
          <button key={p.id} type="button" className="pt-photo" onClick={() => setOpen(p)}>
            <SecureImg src={p.content.url} alt={p.title} loading="lazy" />
            <div>
              <b>{p.title}</b>
              <div className="pt-small" style={{ margin: 0 }}>
                {fmtDate(p.content.date)}
                {p.content.category ? ` · ${p.content.category}` : ''}
              </div>
            </div>
          </button>
        ))}
      </div>
      {open && (
        <div className="pt-lightbox" onClick={() => setOpen(null)} role="dialog" aria-modal="true">
          <SecureImg src={open.content.url} alt={open.title} />
          <div>
            <b>{open.title}</b> · {fmtDate(open.content.date)}
          </div>
          {open.content.caption && <div style={{ maxWidth: 700, textAlign: 'center' }}>{open.content.caption}</div>}
        </div>
      )}
    </>
  );
};

