/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Data tables of weekly and monthly reports (shared by Reports, where they
 * are frozen on approval, and the read-only view of reports prepared in the
 * earlier Weekly & Monthly Reports format).
 */

import React, { useMemo, useState } from 'react';
import { useCommand } from './context.tsx';
import { ProjectReport, ReportNarrative, ReportType } from '../types/index.ts';
import {
  buildWeeklyContent,
  buildMonthlyContent,
  WeeklyContent,
  MonthlyContent,
  ReportContent,
  ReportRow,
  weeklyReportId,
  monthlyReportId,
  IssueRow,
  reportToCsv,
  fmtVar,
} from '../domain/reports.ts';
import { fmtDate, fmtRange, monthLabel, monthRange, weekRange } from '../domain/dates.ts';
import { Banner, Kpi, StatusPill, Empty, ConfirmDialog, downloadFile, pct, HealthBadge, Pill } from './ui.tsx';
import { LOGO_SVG } from '../constants/assets.ts';
import { useStore } from '../firebase/useStore.ts';
import { dailyReportStore, narrativeStore } from '../firebase/opsStores.ts';
import { summarizeDailyReports, type DailySummary } from '../domain/dailyCompliance.ts';
import { useNarrativeSchedule } from './narrativeApi.ts';
import { hasDataTables, portalReportId } from '../domain/reportRecords.ts';

export function reportTitle(type: ReportType, periodStart: string, periodEnd: string): string {
  return type === 'weekly' ? `Weekly Accomplishment Report — ${fmtRange(periodStart, periodEnd)}` : `Monthly Project Report — ${monthLabel(periodStart.slice(0, 7))}`;
}

/**
 * Data tables of a weekly or monthly report computed live from the records
 * (master register, milestones, issues, snapshots, daily and weekly reports).
 */
export function useReportContent(type: ReportType, anchor: string, enabled = true): { content: ReportContent | null; loaded: boolean } {
  const { register, data, issues, snapshots, reports, today } = useCommand();
  const range = type === 'weekly' ? weekRange(anchor) : monthRange(anchor);
  const dailyStore = useStore(dailyReportStore, enabled);
  const narStore = useStore(narrativeStore, enabled && type === 'monthly');
  const sched = useNarrativeSchedule();
  const content = useMemo<ReportContent | null>(() => {
    if (!enabled) return null;
    const daily = summarizeDailyReports(dailyStore.items, range.start, range.end, today, sched.dailyReporter || null);
    return type === 'weekly'
      ? { ...buildWeeklyContent(register, data.milestones, issues, snapshots, anchor, today), daily }
      : { ...buildMonthlyContent(register, data.milestones, issues, snapshots, reports, anchor, today, narStore.items), daily };
  }, [enabled, type, register, data.milestones, issues, snapshots, reports, anchor, today, dailyStore.items, narStore.items, range.start, range.end, sched.dailyReporter]);
  // Frozen copies must not be taken before the daily (and, for monthly, weekly) reports have loaded
  return { content, loaded: dailyStore.loaded && (type !== 'monthly' || narStore.loaded) };
}

/** Address of the weekly / monthly report of a period: the report in Reports, else one in the earlier format, else Generate. */
export function useReportLink(): (type: ReportType, date: string) => string {
  const { reports } = useCommand();
  const nar = useStore(narrativeStore);
  return (type, date) => {
    const pid = type === 'monthly' ? monthlyReportId(date) : weeklyReportId(date);
    const rank = { final: 4, approved: 3, review: 2, draft: 1 } as const;
    const n = nar.items.filter((x) => x.type === type && !x.subjectId && portalReportId(x) === pid).sort((a, b) => rank[b.status] - rank[a.status])[0];
    if (n) return `narrative/archive/${n.id}`;
    if (reports.some((r) => r.id === pid)) return `narrative/archive/legacy=${pid}`;
    return 'narrative/generate';
  };
}

/**
 * A weekly or monthly report prepared in the earlier Weekly & Monthly Reports
 * format. Kept read-only: approved reports show the figures frozen at
 * approval, earlier approved versions stay viewable, and exports still work.
 * New reports for a period are prepared, approved and published in Reports.
 */
export const LegacyReport: React.FC<{ id: string }> = ({ id }) => {
  const { reports, actions, isManager } = useCommand();
  const nar = useStore(narrativeStore);
  const saved = reports.find((r) => r.id === id);
  const approved = !!saved && !!saved.frozen && ['approved', 'published', 'archived'].includes(saved.status);
  const type: ReportType = saved?.type || (id.startsWith('M-') ? 'monthly' : 'weekly');
  const live = useReportContent(type, saved?.periodStart || weekRange(new Date().toISOString().slice(0, 10)).start, !!saved && !approved);
  const versions = saved?.versions || [];
  const [viewVersion, setViewVersion] = useState<number | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [busy, setBusy] = useState(false);
  // The report of the same period in Reports (it replaces this one on the client portal when published)
  const current = nar.items.find((n) => hasDataTables(n) && portalReportId(n) === id);

  if (!saved)
    return (
      <Empty>
        This report was not found.{' '}
        <button type="button" className="cv-linkbtn" onClick={() => actions.navigate('narrative/archive')}>
          Report Archive
        </button>
      </Empty>
    );
  const shownVersion = viewVersion !== null ? versions[viewVersion] : undefined;
  const content: ReportContent | null = shownVersion ? (shownVersion.frozen as ReportContent) : approved ? (saved.frozen as ReportContent) : live.content;
  const narrative = shownVersion ? shownVersion.narrative : saved.narrative;
  const print = () => content && actions.printElement(() => <ReportDocument content={content} narrative={narrative} title={saved.title} report={saved} printMode />, saved.title);
  const archive = async () => {
    setConfirmArchive(false);
    setBusy(true);
    await actions.setReportPublishing(saved.id, 'archived');
    setBusy(false);
  };

  return (
    <div>
      <div className="cv-filters">
        <button type="button" className="cv-btn sm" onClick={() => actions.navigate('narrative/archive')}>
          ← Report Archive
        </button>
        <ReportStatusStamp report={saved} />
        <span className="cv-spacer" />
        <button type="button" className="cv-btn sm" onClick={print} disabled={!content}>
          Export PDF
        </button>
        <button type="button" className="cv-btn sm" disabled={!content} onClick={() => content && downloadFile(`Convengers_${id}.csv`, reportToCsv(content, saved.title), 'text/csv;charset=utf-8')}>
          ⬇ CSV
        </button>
        <button
          type="button"
          className="cv-btn sm"
          onClick={() => downloadFile(`Convengers_${id}.json`, JSON.stringify({ app: 'convengers-bahay-build', kind: 'report', report: saved, content }, null, 2), 'application/json')}
        >
          ⬇ JSON
        </button>
      </div>
      <Banner kind="info">
        Prepared in the earlier Weekly &amp; Monthly Reports format, which is now part of Reports. It is kept unchanged and read-only.{' '}
        {current ? (
          <>
            This {type === 'monthly' ? 'month' : 'week'} is now reported in{' '}
            <button type="button" className="cv-linkbtn" onClick={() => actions.navigate(`narrative/archive/${current.id}`)}>
              {current.reference}
            </button>
            {current.publishedAt ? ', which is the copy on the client portal.' : '.'}
          </>
        ) : (
          <>
            To report this {type === 'monthly' ? 'month' : 'week'} again — with the data tables, approval and client-portal publishing —{' '}
            <button type="button" className="cv-linkbtn" onClick={() => actions.navigate('narrative/generate')}>
              generate the {type} report in Reports
            </button>
            .
          </>
        )}
      </Banner>
      {approved ? (
        <Banner kind="ok">
          Approved by {saved.approvedBy} on {fmtDate(saved.approvedAt!.slice(0, 10))}; figures frozen at approval.
          {saved.status === 'published' && ` On the client portal since ${fmtDate(saved.publishedAt!.slice(0, 10))} (client-safe version).`}
          {saved.status === 'archived' && (current?.publishedAt ? ' Archived — replaced on the client portal by the report in Reports.' : ' Archived — not on the client portal.')}
          {isManager && saved.status === 'published' && (
            <span className="cv-row" style={{ marginTop: 8 }}>
              <button type="button" className="cv-btn sm" disabled={busy} onClick={() => setConfirmArchive(true)}>
                Unpublish &amp; archive
              </button>
            </span>
          )}
        </Banner>
      ) : (
        <Banner kind="warn">
          {versions.length ? `Reopened for revision ${versions.length + 1} and never approved again` : 'Never approved'} — the figures below are computed live from the current
          records, not frozen.
          {versions.some((v) => v.status === 'published') && !current?.publishedAt && ' The client portal still shows the last published version.'}
        </Banner>
      )}
      {versions.length > 0 && (
        <div className="cv-card" style={{ marginBottom: 12 }}>
          <div className="cv-card-h">
            <h3 className="cv-card-t">Earlier approved versions</h3>
            <span className="cv-card-note">Kept unchanged for the audit trail</span>
          </div>
          <ul className="cv-list" style={{ margin: 0, paddingLeft: 18 }}>
            {versions.map((v, i) => (
              <li key={v.version} style={{ marginBottom: 4 }}>
                <b>Version {v.version}</b> — {v.status}
                {v.approvedBy ? `, approved by ${v.approvedBy}${v.approvedAt ? ` on ${fmtDate(v.approvedAt.slice(0, 10))}` : ''}` : ''}; revised by {v.revisedBy} on{' '}
                {fmtDate(v.revisedAt.slice(0, 10))}: {v.reason}{' '}
                <button type="button" className="cv-btn sm ghost" onClick={() => setViewVersion(viewVersion === i ? null : i)}>
                  {viewVersion === i ? 'Show current' : 'View'}
                </button>
              </li>
            ))}
          </ul>
          {shownVersion && <Banner kind="warn">Showing superseded version {shownVersion.version}. It is not the current report.</Banner>}
        </div>
      )}
      {content ? <ReportDocument content={content} narrative={narrative} title={saved.title} report={saved} /> : <Empty>Loading…</Empty>}
      {confirmArchive && (
        <ConfirmDialog
          title="Unpublish and archive this report?"
          message="The report stays locked in the archive and is removed from the client portal."
          confirmLabel="Archive"
          onConfirm={archive}
          onCancel={() => setConfirmArchive(false)}
        />
      )}
    </div>
  );
};

export const ReportStatusStamp: React.FC<{ report?: ProjectReport }> = ({ report }) => {
  if (!report) return <span className="cv-stamp" style={{ color: '#68738A', borderColor: '#9A9AA3' }}>Not generated</span>;
  const map: Record<string, [string, string, string]> = {
    draft: ['Draft', '#8A5300', '#F5A623'],
    review: ['For Review', '#8A5300', '#F5A623'],
    approved: ['🔒 Approved', '#1E8E5E', '#22A06B'],
    published: ['🔒 Published', '#7026C8', '#7026C8'],
    archived: ['🔒 Archived', '#777777', '#C7C7D0'],
  };
  const [label, fg, bd] = map[report.status] || map.draft;
  return (
    <span className="cv-stamp" style={{ color: fg, borderColor: bd, background: '#FFFFFF' }}>
      {label}
    </span>
  );
};

// ---------- Report document (screen & print) ----------
const RowsTable: React.FC<{ rows: ReportRow[]; empty: string; showPlanned?: boolean }> = ({ rows, empty, showPlanned = true }) =>
  rows.length ? (
    <div className="cv-table-wrap">
      <table className="cv-table">
        <thead>
          <tr>
            <th>Activity</th>
            <th>Workstream</th>
            <th>Responsible</th>
            <th>Schedule</th>
            <th>Status</th>
            <th className="num">Actual</th>
            {showPlanned && <th className="num">Planned</th>}
            <th>Note</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="cv-strong">{r.name}</td>
              <td className="nowrap">{r.workstream}</td>
              <td>{r.owner}</td>
              <td className="nowrap">{fmtRange(r.start, r.finish)}</td>
              <td>
                <StatusPill status={r.status} />
              </td>
              <td className="num">{r.progress}%</td>
              {showPlanned && <td className="num">{r.planned}%</td>}
              <td className="cv-dim">{r.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="cv-dim">{empty}</p>
  );

const IssuesTable: React.FC<{ rows: IssueRow[]; empty: string }> = ({ rows, empty }) =>
  rows.length ? (
    <div className="cv-table-wrap">
      <table className="cv-table">
        <thead>
          <tr>
            <th>Issue / risk</th>
            <th>Type</th>
            <th>Severity</th>
            <th>Status</th>
            <th>Owner</th>
            <th>Due</th>
            <th>Corrective action</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <tr key={i.id}>
              <td className="cv-strong">{i.title}</td>
              <td>{i.type}</td>
              <td>{i.severity}</td>
              <td>{i.status}</td>
              <td>{i.owner}</td>
              <td className="nowrap">{fmtDate(i.dueDate)}</td>
              <td className="cv-dim">{i.correctiveAction || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="cv-dim">{empty}</p>
  );

/** Daily Construction Reports behind a weekly / monthly report: coverage of working days and the reports themselves. */
const DailyReportsSection: React.FC<{ d: DailySummary; heading: string; sub?: boolean }> = ({ d, heading, sub }) => {
  const H = sub ? 'h3' : 'h2';
  return (
    <>
      <H>{heading}</H>
      <p style={{ fontSize: 13 }}>
        {d.reporter && <>Required daily reporter: {d.reporter.name}. </>}
        {d.workDays.length
          ? `${d.reportedDays.length} of ${d.workDays.length} working days up to ${fmtDate(d.asOf)} have a submitted report${d.reporter ? ` from ${d.reporter.name}` : ''}.`
          : 'No working days have passed in this period yet.'}
        {d.missingDays.length > 0 && <> Not submitted: {d.missingDays.map((x) => fmtDate(x, false)).join(', ')}.</>}
        {d.workerDays !== null && <> Recorded manpower: {d.workerDays} worker-days.</>}
        {d.unverified.length > 0 && <> {d.unverified.length} more {d.unverified.length === 1 ? 'report is' : 'reports are'} not yet submitted and not included.</>}
      </p>
      {d.reports.length ? (
        <div className="cv-table-wrap">
          <table className="cv-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Reference</th>
                <th>Prepared by</th>
                <th>Status</th>
                <th className="num">Activities</th>
                <th className="num">Manpower</th>
                <th className="num">Photos</th>
                <th>Issues, delays, safety</th>
              </tr>
            </thead>
            <tbody>
              {d.reports.map((r) => (
                <tr key={r.id}>
                  <td className="nowrap">{fmtDate(r.date, false)}</td>
                  <td className="nowrap">
                    <a href={`#/site/history/${r.id}`}>{r.reference}</a>
                  </td>
                  <td>{r.preparedBy}</td>
                  <td>{r.status === 'under_review' ? 'Under review' : r.status === 'approved' ? 'Approved' : 'Submitted'}</td>
                  <td className="num">{r.activities}</td>
                  <td className="num">{r.manpower === null ? 'Not recorded' : r.manpower}</td>
                  <td className="num">{r.photos}</td>
                  <td className="cv-dim">{r.concerns || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="cv-dim">No Daily Construction Reports were submitted for this period.</p>
      )}
    </>
  );
};

const Narr: React.FC<{ text?: string; fallback?: string }> = ({ text, fallback }) =>
  text && text.trim() ? <p>{text}</p> : fallback ? <p className="cv-dim">{fallback}</p> : null;

const ProgressStrip: React.FC<{ c: ReportContent }> = ({ c }) => (
  <div className="cv-kpis">
    <Kpi label="Actual accomplishment" value={pct(c.metrics.actualPct)} accent sub="Weighted physical progress" />
    <Kpi label="Planned progress" value={pct(c.metrics.plannedPct)} sub="Baseline plan" />
    <Kpi label="Progress variance" value={fmtVar(c.metrics.variancePct)} color={c.metrics.variancePct < 0 ? '#E5484D' : '#22A06B'} sub={c.metrics.spi ? `SPI ${c.metrics.spi}` : ''} />
    <Kpi
      label={c.kind === 'weekly' ? 'Gained this week' : 'Gained this month'}
      value={c.progressGain === null ? 'n/a' : `${c.progressGain >= 0 ? '+' : ''}${c.progressGain} pts`}
      sub={c.progressGain === null ? 'No snapshot at period start' : `${c.progressStart.actual}% → ${c.progressEnd.actual}%`}
    />
    <Kpi label="Forecast completion" value={fmtDate(c.metrics.projectedCompletion)} sub={`Target ${fmtDate(c.metrics.targetCompletion)}`} />
  </div>
);

export const ReportDocument: React.FC<{ content: ReportContent; narrative: ReportNarrative; title: string; report?: ProjectReport; printMode?: boolean; appendix?: boolean }> = ({
  content: c,
  narrative: n,
  title,
  report,
  appendix,
}) => (
  <article className="cv-doc">
    {appendix ? (
      <header className="cv-doc-head" style={{ alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div className="cv-h1" style={{ fontSize: 20 }}>
            {title}
          </div>
          <div className="cv-dim">
            Period {fmtRange(c.periodStart, c.periodEnd)} · Computed {fmtDate(c.generatedAt.slice(0, 10))}
          </div>
        </div>
        <HealthBadge level={c.metrics.health} />
      </header>
    ) : (
    <header className="cv-doc-head">
      <img src={LOGO_SVG} alt="Convengers emblem" />
      <div style={{ flex: 1, minWidth: 200 }}>
        <div className="cv-kicker">Convengers Bahay Build · Project Management Command Center</div>
        <div className="cv-h1" style={{ fontSize: 26 }}>
          {title}
        </div>
        <div className="cv-dim">
          Period {fmtRange(c.periodStart, c.periodEnd)} · Generated {fmtDate(c.generatedAt.slice(0, 10))}
          {report?.approvedAt ? ` · Approved by ${report.approvedBy} on ${fmtDate(report.approvedAt.slice(0, 10))}` : report ? ` · ${report.status === 'review' ? 'FOR REVIEW' : 'DRAFT'}` : ' · DRAFT (not saved)'}
        </div>
      </div>
      <HealthBadge level={c.metrics.health} />
    </header>
    )}

    {c.kind === 'weekly' ? <WeeklyBody c={c} n={n} appendix={appendix} /> : <MonthlyBody c={c} n={n} appendix={appendix} />}

    <p className="cv-dim" style={{ marginTop: 18, borderTop: '1px solid var(--cv-line)', paddingTop: 8 }}>
      Figures are computed from the Convengers master project database. Actual accomplishment is the working-day weighted average of recorded scope
      progress; planned accomplishment follows the preserved baseline schedule. Values marked n/a had no recorded data — nothing is estimated.
    </p>
  </article>
);

const WeeklyBody: React.FC<{ c: WeeklyContent; n: ReportNarrative; appendix?: boolean }> = ({ c, n, appendix }) => (
  <>
    {!appendix && (
      <>
        <h2>Executive summary</h2>
        <Narr text={n.executiveSummary} fallback={c.autoSummary} />
      </>
    )}
    <ProgressStrip c={c} />
    {c.daily && <DailyReportsSection d={c.daily} heading="Daily Construction Reports" />}
    <h2>Construction accomplishments</h2>
    <Narr text={n.construction} />
    <RowsTable rows={c.constructionUpdates} empty="No construction progress updates were recorded this week." />
    <h2>Production updates</h2>
    <Narr text={n.production} />
    <RowsTable rows={c.productionUpdates} empty="No production shoots or updates this week." showPlanned={false} />
    <h2>Completed activities</h2>
    <RowsTable rows={c.completed} empty="No activities completed this week." />
    <h2>Ongoing activities</h2>
    <RowsTable rows={c.ongoing} empty="No ongoing activities." />
    <h2>Delayed activities</h2>
    <RowsTable rows={c.delayed} empty="No delayed activities." />
    <h2>Issues & corrective actions</h2>
    <Narr text={n.issues} />
    <IssuesTable rows={c.issuesOpen} empty="No open issues on the log." />
    {(n.correctiveActions || c.correctiveActions.length > 0) && (
      <>
        <Narr text={n.correctiveActions} />
        {!n.correctiveActions && (
          <ul style={{ fontSize: 13 }}>
            {c.correctiveActions.map((a, i) => (
              <li key={i}>
                <b>{a.title}:</b> {a.action} {a.owner && <span className="cv-dim">({a.owner})</span>}
              </li>
            ))}
          </ul>
        )}
      </>
    )}
    <h2>Milestones (this week & next)</h2>
    <RowsTable rows={c.milestones} empty="No milestones due this week or next." />
    <h2>Next week's activities</h2>
    <Narr text={n.nextPeriod} />
    <RowsTable rows={c.nextWeek} empty="No activities scheduled for next week." />
  </>
);

const MonthlyBody: React.FC<{ c: MonthlyContent; n: ReportNarrative; appendix?: boolean }> = ({ c, n, appendix }) => (
  <>
    {!appendix && (
      <>
        <h2>1. Executive summary</h2>
        <Narr text={n.executiveSummary} fallback={c.autoSummary} />
      </>
    )}
    <h2>2. Overall project performance</h2>
    <ProgressStrip c={c} />
    <p className="cv-dim">Health: {c.metrics.healthReasons.join(' · ')}</p>
    <h2>3. Construction performance</h2>
    <Narr text={n.construction} />
    <div className="cv-table-wrap">
      <table className="cv-table">
        <thead>
          <tr>
            <th>Workstream</th>
            <th className="num">Weight</th>
            <th className="num">Actual</th>
            <th className="num">Planned</th>
            <th className="num">Variance</th>
            <th className="num">Completed</th>
            <th className="num">Delayed</th>
          </tr>
        </thead>
        <tbody>
          {c.workstreams.map((w) => (
            <tr key={w.key}>
              <td className="cv-strong">{w.label}</td>
              <td className="num">{w.weight}%</td>
              <td className="num">{w.actual}%</td>
              <td className="num">{w.planned}%</td>
              <td className={`num ${w.actual - w.planned < 0 ? 'cv-late' : ''}`}>{(w.actual - w.planned).toFixed(1)}</td>
              <td className="num">
                {w.completed}/{w.count}
              </td>
              <td className="num">{w.delayed}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <p className="cv-strong">Completed this month</p>
    <RowsTable rows={c.construction.completed} empty="No construction activities completed this month." />
    <p className="cv-strong">Delayed</p>
    <RowsTable rows={c.construction.delayed} empty="No delayed construction activities." />
    <h2>4. Production performance</h2>
    <Narr text={n.production} />
    <div className="cv-row" style={{ marginBottom: 6 }}>
      <Pill label={`Shoot windows: ${c.production.windows ?? c.production.shoots.length}`} color="#7026C8" />
      <Pill label={`Completed: ${c.production.completed}`} color="#22A06B" />
      <Pill label={`Scheduled: ${c.production.scheduled}`} color="#A34FEA" />
      <Pill label={`Tentative: ${c.production.tentative}`} color="#F5A623" />
      <Pill label={`Rescheduled: ${c.production.rescheduled}`} color="#A34FEA" />
    </div>
    <RowsTable rows={c.production.shoots} empty="No shoots this month." showPlanned={false} />
    <h2>5. Weekly accomplishment summary</h2>
    {c.weekly.length ? (
      <div className="cv-table-wrap">
        <table className="cv-table">
          <thead>
            <tr>
              <th>Week</th>
              <th>Report</th>
              <th className="num">Actual at week end</th>
              <th>Summary</th>
            </tr>
          </thead>
          <tbody>
            {c.weekly.map((w) => (
              <tr key={w.id}>
                <td className="nowrap cv-strong">{w.title}</td>
                <td>{w.status}</td>
                <td className="num">{w.actual === null ? 'n/a' : `${w.actual}%`}</td>
                <td className="cv-dim">{w.summary || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <p className="cv-dim">No weeks in this period.</p>
    )}
    {c.daily && <DailyReportsSection d={c.daily} heading="Daily Construction Reports this month" sub />}
    <h2>6. Milestone accomplishments</h2>
    <RowsTable rows={c.milestones} empty="No milestones fell within this month." />
    <h2>7. Issues and corrective actions</h2>
    <Narr text={n.issues} />
    <p className="cv-strong">Raised this month</p>
    <IssuesTable rows={c.issuesRaised} empty="No issues raised this month." />
    <p className="cv-strong">Resolved this month</p>
    <IssuesTable rows={c.issuesResolved} empty="No issues resolved this month." />
    <p className="cv-strong">Still open</p>
    <IssuesTable rows={c.issuesOpen} empty="No open issues." />
    <h2>8. Planned vs. actual progress</h2>
    <div className="cv-table-wrap">
      <table className="cv-table">
        <thead>
          <tr>
            <th>Point</th>
            <th>Date</th>
            <th className="num">Planned</th>
            <th className="num">Actual</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>
          {[
            ['Start of month', c.progressStart],
            ['End of month / as of', c.progressEnd],
          ].map(([label, p]: any) => (
            <tr key={label}>
              <td className="cv-strong">{label}</td>
              <td>{fmtDate(p.date)}</td>
              <td className="num">{p.planned}%</td>
              <td className="num">{p.actual === null ? 'n/a' : `${p.actual}%`}</td>
              <td className="cv-dim">{p.source === 'none' ? 'No snapshot recorded' : p.source}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <h2>9. Next month's projected activities</h2>
    <Narr text={n.nextPeriod} />
    {c.nextMonth.length ? (
      <div className="cv-table-wrap">
        <table className="cv-table">
          <thead>
            <tr>
              <th>Activity</th>
              <th>Workstream</th>
              <th>Schedule</th>
              <th>Commitment</th>
              <th>Responsible</th>
              <th>Risk notes</th>
            </tr>
          </thead>
          <tbody>
            {c.nextMonth.map((r) => (
              <tr key={r.id}>
                <td className="cv-strong">{r.name}</td>
                <td className="nowrap">{r.workstream}</td>
                <td className="nowrap">{fmtRange(r.start, r.finish)}</td>
                <td>
                  <Pill label={r.outlook} color={r.outlook === 'At risk' ? '#E5484D' : r.outlook === 'Confirmed' ? '#22A06B' : r.outlook === 'Tentative' ? '#F5A623' : '#A34FEA'} />
                </td>
                <td>{r.owner}</td>
                <td className="cv-dim">{r.reasons.join('; ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <p className="cv-dim">No activities scheduled next month.</p>
    )}
    <h2>10. Management recommendations</h2>
    {n.recommendations?.trim() ? (
      <p>{n.recommendations}</p>
    ) : c.autoRecommendations.length ? (
      <ul style={{ fontSize: 13 }}>
        {c.autoRecommendations.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>
    ) : (
      <p className="cv-dim">No recommendations — no critical items recorded.</p>
    )}
  </>
);

export const ReportsEmpty: React.FC = () => <Empty>No reports.</Empty>;
