/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Report archive parts: weekly and monthly reports in the earlier format
 * (read-only) and the progress snapshot history.
 */

import React, { useMemo, useState } from 'react';
import { useCommand } from './context.tsx';
import { ProjectReport } from '../types/index.ts';
import { ReportContent, reportToCsv } from '../domain/reports.ts';
import { fmtDate, fmtRange, monthLabel } from '../domain/dates.ts';
import { Card, Empty, downloadFile, pct } from './ui.tsx';
import { ReportDocument, ReportStatusStamp } from './Reports.tsx';
import { plural } from '../utils/plural.ts';
import { useStore } from '../firebase/useStore.ts';
import { narrativeStore } from '../firebase/opsStores.ts';

/**
 * Weekly and monthly reports prepared in the earlier Weekly & Monthly Reports
 * format. They are kept unchanged and read-only (approved ones with the
 * figures frozen at approval) and open in a read-only view.
 */
export const EarlierReports: React.FC = () => {
  const { reports, snapshots, actions, isAdmin } = useCommand();
  const nar = useStore(narrativeStore);
  const [onlyApproved, setOnlyApproved] = useState(false);
  const list = reports.filter((r) => !onlyApproved || !!r.frozen);

  const tree = useMemo(() => {
    const years = new Map<string, Map<string, ProjectReport[]>>();
    list.forEach((r) => {
      const y = r.periodEnd.slice(0, 4);
      const m = r.periodEnd.slice(0, 7);
      if (!years.has(y)) years.set(y, new Map());
      const ym = years.get(y)!;
      ym.set(m, [...(ym.get(m) || []), r]);
    });
    return Array.from(years.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([y, ms]) => ({
        year: y,
        months: Array.from(ms.entries())
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([m, rs]) => ({ key: m, reports: rs.sort((a, b) => (a.type === b.type ? b.periodStart.localeCompare(a.periodStart) : a.type === 'monthly' ? -1 : 1)) })),
      }));
  }, [list]);

  const exportAll = () => {
    downloadFile(
      `Convengers_Report_Archive_${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify({ app: 'convengers-bahay-build', kind: 'archive', exportedAt: new Date().toISOString(), reports, narrativeReports: nar.items, snapshots }, null, 2),
      'application/json'
    );
  };

  const printReport = (r: ProjectReport) =>
    actions.printElement(() => <ReportDocument content={r.frozen as ReportContent} narrative={r.narrative} title={r.title} report={r} printMode />, r.title);

  return (
    <Card
      title="Earlier weekly & monthly reports"
      note="Prepared before weekly and monthly reports moved into Reports · kept unchanged and read-only"
      actions={
        <button type="button" className="cv-btn sm" onClick={exportAll}>
          ⬇ Export whole archive (JSON)
        </button>
      }
    >
      <label className="cv-row" style={{ fontSize: 13, marginBottom: 8 }}>
        <input type="checkbox" checked={onlyApproved} onChange={(e) => setOnlyApproved(e.target.checked)} /> Approved reports only
      </label>
      {tree.length ? (
        tree.map((y) => (
          <div key={y.year} style={{ marginBottom: 10 }}>
            <div className="cv-strong" style={{ marginBottom: 4 }}>
              {y.year} · {plural(y.months.reduce((s, m) => s + m.reports.length, 0), 'report')}
            </div>
            {y.months.map((m) => (
              <div key={m.key} style={{ marginBottom: 12 }}>
                <div className="cv-kpi-l" style={{ marginBottom: 6 }}>
                  {monthLabel(m.key)}
                </div>
                <div className="cv-list">
                  {m.reports.map((r) => (
                    <div key={r.id} className="cv-li">
                      <div className="cv-li-main">
                        <div className="cv-li-t">{r.title}</div>
                        <div className="cv-li-s">
                          {r.type === 'weekly' ? 'Weekly' : 'Monthly'} · {fmtRange(r.periodStart, r.periodEnd)} ·{' '}
                          {r.approvedAt ? `approved ${fmtDate(r.approvedAt.slice(0, 10))} by ${r.approvedBy}${r.status === 'published' ? ' · on client portal' : r.status === 'archived' ? ' · archived' : ''}` : `${r.status === 'review' ? 'for review' : 'draft'} updated ${fmtDate(r.updatedAt.slice(0, 10))}`}
                          {r.frozen ? ` · actual ${pct((r.frozen as ReportContent).metrics.actualPct)}` : ''}
                          {r.versions?.length ? ` · ${plural(r.versions.length, 'earlier version')}` : ''}
                          {r.localOnly ? ' · this device only' : ''}
                        </div>
                      </div>
                      <div className="cv-row" style={{ gap: 4 }}>
                        <ReportStatusStamp report={r} />
                        <button type="button" className="cv-btn sm" onClick={() => actions.navigate(`narrative/archive/legacy=${r.id}`)}>
                          View
                        </button>
                        {r.frozen && (
                          <button type="button" className="cv-btn sm ghost" onClick={() => printReport(r)} aria-label={`Print ${r.title}`}>
                            🖨
                          </button>
                        )}
                        {r.frozen && (
                          <button type="button" className="cv-btn sm ghost" onClick={() => downloadFile(`Convengers_${r.id}.csv`, reportToCsv(r.frozen as ReportContent, r.title), 'text/csv;charset=utf-8')}>
                            CSV
                          </button>
                        )}
                        <button
                          type="button"
                          className="cv-btn sm ghost"
                          onClick={() => downloadFile(`Convengers_${r.id}.json`, JSON.stringify({ app: 'convengers-bahay-build', kind: 'report', report: r }, null, 2), 'application/json')}
                        >
                          JSON
                        </button>
                        {isAdmin && !r.frozen && !r.versions?.length && (
                          <button type="button" className="cv-btn sm danger" onClick={() => actions.deleteReport(r.id)}>
                            Delete draft
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))
      ) : (
        <Empty>No reports in the earlier format.</Empty>
      )}
    </Card>
  );
};

/** Daily point-in-time progress records (used for trends and the report figures). */
export const ProgressHistory: React.FC = () => {
  const { snapshots } = useCommand();
  return (
    <Card title="Progress History" note="Daily point-in-time records used for trends. Read-only.">
      {snapshots.length ? (
        <div className="cv-table-wrap" style={{ maxHeight: 360 }}>
          <table className="cv-table">
            <thead>
              <tr>
                <th>Date</th>
                <th className="num">Actual</th>
                <th className="num">Planned</th>
                <th className="num">Completed</th>
                <th className="num">Ongoing</th>
                <th className="num">Delayed</th>
                <th>Captured by</th>
              </tr>
            </thead>
            <tbody>
              {[...snapshots].reverse().map((s) => (
                <tr key={s.id}>
                  <td className="nowrap cv-strong">{fmtDate(s.date)}</td>
                  <td className="num">{s.actualPct}%</td>
                  <td className="num">{s.plannedPct}%</td>
                  <td className="num">{s.counts.completed}</td>
                  <td className="num">{s.counts.ongoing}</td>
                  <td className="num">{s.counts.delayed}</td>
                  <td className="cv-dim">
                    {s.capturedBy}
                    {s.localOnly ? ' · this device only' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No snapshots yet.</Empty>
      )}
    </Card>
  );
};
