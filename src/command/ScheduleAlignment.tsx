/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shoot windows vs construction: each shoot window compared with the
 * construction schedule (linked scope, overlap, coordination alerts).
 * Formerly Production Monitoring › Schedule alignment; now a tab of
 * Production Alignment. Read-only; neither calendar is ever changed here.
 */

import React, { useState } from 'react';
import { useCommand } from './context.tsx';
import { addDays, fmtRange } from '../domain/dates.ts';
import { ALIGNMENT_COLORS, AlignmentClass, alignmentSummary } from '../domain/alignment.ts';
import { Pill, Empty, Card } from './ui.tsx';

export const AlignmentView: React.FC = () => {
  const { alignment, actions, today } = useCommand();
  const [cls, setCls] = useState<string>('');
  const [showPast, setShowPast] = useState(false);
  const summary = alignmentSummary(alignment);
  const rows = alignment
    .filter((a) => !cls || a.classification === cls)
    .filter((a) => showPast || a.classification !== 'Completed' || (a.episode.finish || '') >= addDays(today, -14))
    .sort((a, b) => (a.episode.start || '').localeCompare(b.episode.start || ''));

  return (
    <div className="cv-grid" style={{ gap: 14 }}>
      <Card title="How alignment works" note="Production and construction calendars stay independent">
        <div className="cv-sub" style={{ marginTop: 0 }}>
          Each shoot window is compared with the construction schedule. When a date changes in one calendar, the other is <b>never overwritten</b>; instead
          this view raises a coordination or conflict alert. Links between an episode and the construction scope it documents are taken from the episode's
          declared dependencies, otherwise auto-matched from its “scope of work” text (marked <i>auto-matched</i> — confirm or set dependencies in the editor).
        </div>
        <div className="cv-row" style={{ marginTop: 10, gap: 6 }}>
          <button type="button" className={`cv-btn sm ${cls === '' ? 'purple' : 'ghost'}`} onClick={() => setCls('')}>
            All ({alignment.length})
          </button>
          {(Object.keys(summary) as AlignmentClass[]).map((k) => (
            <button
              type="button"
              key={k}
              className={`cv-btn sm ${cls === k ? 'purple' : 'ghost'}`}
              style={{ borderColor: ALIGNMENT_COLORS[k] }}
              onClick={() => setCls(cls === k ? '' : k)}
            >
              <span className="cv-dot" style={{ background: ALIGNMENT_COLORS[k] }} /> {k} ({summary[k]})
            </button>
          ))}
          <label className="cv-row" style={{ fontSize: 13 }}>
            <input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} /> Show older completed shoots
          </label>
        </div>
      </Card>
      {rows.length ? (
        <div className="cv-table-wrap">
          <table className="cv-table">
            <thead>
              <tr>
                <th className="sticky">Episode / shoot</th>
                <th>Shoot window</th>
                <th>Class</th>
                <th>Construction linked / overlapping</th>
                <th>Characters</th>
                <th>Alerts & required coordination</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.episode.id} className="clickable" onClick={() => actions.openActivity(a.episode.id)}>
                  <td className="sticky" style={{ minWidth: 200 }}>
                    <div className="cv-strong">{a.episode.name}</div>
                    <div className="cv-dim">
                      {a.episode.episodeStatus} · {a.episode.location || 'Location TBC'} · {a.episode.owner || 'No director'}
                    </div>
                  </td>
                  <td className="nowrap">
                    {fmtRange(a.episode.start, a.episode.finish)}
                    {a.episode.revisionCount > 0 && <div className="cv-late">Re-scheduled {a.episode.revisionCount}×</div>}
                  </td>
                  <td>
                    <Pill label={a.classification} color={ALIGNMENT_COLORS[a.classification]} />
                  </td>
                  <td style={{ minWidth: 220 }}>
                    {a.linked.length ? (
                      a.linked.map((l) => (
                        <div key={l.scope.id}>
                          <span className={l.overlapping ? 'cv-good' : 'cv-late'}>{l.overlapping ? '●' : '○'}</span> {l.scope.name}{' '}
                          <span className="cv-dim">
                            ({l.scope.workstream}, {fmtRange(l.scope.start, l.scope.finish)}
                            {l.explicit ? '' : ', auto'})
                          </span>
                        </div>
                      ))
                    ) : (
                      <span className="cv-dim">No linked scope</span>
                    )}
                    {a.overlappingConstruction.length > 0 && (
                      <div className="cv-dim">{a.overlappingConstruction.length} construction activit{a.overlappingConstruction.length === 1 ? 'y' : 'ies'} on site during shoot</div>
                    )}
                  </td>
                  <td style={{ maxWidth: 200 }} className="cv-dim">
                    {a.episode.characters.length ? a.episode.characters.join(', ') : '—'}
                  </td>
                  <td style={{ minWidth: 260 }}>
                    {a.alerts.length ? (
                      a.alerts.map((al, i) => (
                        <div key={i} style={{ fontSize: 12, marginBottom: 3, color: al.severity === 'critical' ? '#E0213B' : al.severity === 'warn' ? '#B45309' : undefined }}>
                          {al.severity === 'critical' ? '⛔' : al.severity === 'warn' ? '⚠️' : 'ℹ️'} {al.message}
                        </div>
                      ))
                    ) : (
                      <span className="cv-good">No coordination needed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No shoots in this classification.</Empty>
      )}
      <Card title="All schedules on one calendar" note="Construction, concrete pours, milestones and production shoots">
        <div className="cv-sub" style={{ marginTop: 0 }}>
          The Project Calendar shows construction, pours, milestones, manpower and production shoots together, with workstream and status filters.
        </div>
        <div className="cv-row" style={{ marginTop: 10 }}>
          <button type="button" className="cv-btn sm" onClick={() => actions.navigate('calendar/month')}>
            Open the Project Calendar
          </button>
        </div>
      </Card>
    </div>
  );
};
