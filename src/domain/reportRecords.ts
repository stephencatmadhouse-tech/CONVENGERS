/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * One report system: weekly and monthly reports are Narrative Reports that
 * also carry the data tables of the former Weekly & Monthly Reports. This
 * module holds the pure rules for them — which reports carry data tables,
 * the client-portal record a report is published to, the client-safe copy,
 * and revising an approved report while keeping the approved version.
 */

import type { ProjectReport, ReportNarrative } from '../types/index.ts';
import type { NarrativeReport, NarrativeVersion, SectionKey } from './narrative.ts';
import type { PortalReport } from './portal.ts';
import { monthlyReportId, weeklyReportId, type ReportContent } from './reports.ts';
import { fmtRange, monthLabel } from './dates.ts';

/** Weekly and monthly reports carry the data tables, are frozen on approval and can be published. */
export const hasDataTables = (r: Pick<NarrativeReport, 'type'>) => r.type === 'weekly' || r.type === 'monthly';

/**
 * Portal record of a report: the same id the former Weekly & Monthly Reports
 * used (W-<monday> / M-<yyyy-mm>), so publishing a period replaces any copy
 * published from the earlier format instead of showing the period twice.
 */
export const portalReportId = (r: Pick<NarrativeReport, 'type' | 'periodStart'>) => (r.type === 'monthly' ? monthlyReportId(r.periodStart) : weeklyReportId(r.periodStart));

/**
 * Title as shown on the client portal and in exports: the report title with its
 * period ("Monthly Construction Progress Report — November 2026"), as the
 * earlier format did, unless the title already names the period.
 */
export function titleWithPeriod(r: Pick<NarrativeReport, 'type' | 'title' | 'periodStart' | 'periodEnd'>): string {
  const period = r.type === 'monthly' ? monthLabel(r.periodStart.slice(0, 7)) : fmtRange(r.periodStart, r.periodEnd);
  return r.title.includes(period) ? r.title : `${r.title} — ${period}`;
}

const text = (r: NarrativeReport, k: SectionKey) => (r.sections.find((s) => s.key === k)?.text || '').trim();

/** The report's written sections in the shape of the data report's narrative fields. */
export function reportNarrativeOf(r: NarrativeReport): ReportNarrative {
  return {
    executiveSummary: text(r, 'summary'),
    construction: text(r, 'accomplishments') || text(r, 'activities'),
    issues: text(r, 'issues'),
    correctiveActions: text(r, 'corrective'),
    nextPeriod: text(r, 'nextPlan'),
    recommendations: text(r, 'conclusion'),
  };
}

/** The report as the publishing / export functions of the data reports expect it (frozen data required to publish). */
export function asProjectReport(r: NarrativeReport, data: ReportContent | undefined = r.data as ReportContent | undefined): ProjectReport {
  return {
    id: portalReportId(r),
    type: r.type === 'monthly' ? 'monthly' : 'weekly',
    periodStart: r.periodStart,
    periodEnd: r.periodEnd,
    title: titleWithPeriod(r),
    status: r.publishedAt ? 'published' : r.status === 'final' || r.status === 'approved' ? 'approved' : r.status === 'review' ? 'review' : 'draft',
    narrative: reportNarrativeOf(r),
    frozen: data,
    createdAt: r.createdAt,
    createdBy: r.preparedBy,
    updatedAt: r.updatedAt,
    updatedBy: r.updatedBy,
    approvedAt: r.approvedAt,
    approvedBy: r.approvedBy,
    publishedAt: r.publishedAt,
    publishedBy: r.publishedBy,
  };
}

/**
 * Reopen an approved or final report as a draft. The approved version — text,
 * figures, frozen data tables, approval and publication — is appended to
 * `versions` unchanged. A client-portal copy stays published until the
 * revision is approved and published again (the caller does not touch it).
 */
export function reviseReport(r: NarrativeReport, by: string, reason: string, now: string): NarrativeReport {
  if (r.status !== 'approved' && r.status !== 'final') throw new Error('Only an approved or final report can be revised.');
  if (!reason.trim()) throw new Error('Give a reason for the revision.');
  const prev = r.versions || [];
  const v: NarrativeVersion = {
    version: prev.length + 1,
    status: r.status,
    sections: r.sections,
    figures: r.figures,
    ...(r.data !== undefined ? { data: r.data } : {}),
    ...(r.approvedBy ? { approvedBy: r.approvedBy, approvedAt: r.approvedAt } : {}),
    ...(r.finalizedBy ? { finalizedBy: r.finalizedBy, finalizedAt: r.finalizedAt } : {}),
    ...(r.publishedAt ? { publishedBy: r.publishedBy, publishedAt: r.publishedAt } : {}),
    revisedAt: now,
    revisedBy: by,
    reason: reason.trim(),
  };
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { data: _d, approvedBy: _a, approvedAt: _b, finalizedBy: _f, finalizedAt: _g, publishedAt: _p, publishedBy: _q, reviewedBy: _r, ...rest } = r;
  return {
    ...rest,
    status: 'draft',
    versions: [...prev, v],
    revisions: [...r.revisions, { at: now, by, action: `Reopened for revision (version ${v.version} kept)`, note: reason.trim() }],
    updatedAt: now,
    updatedBy: by,
  };
}

/** A photo of a published weekly report, as the client portal shows it. */
export type PortalReportPhoto = NonNullable<PortalReport['photos']>[number];

/**
 * Photos a weekly report publishes to the Progress Gallery: the photos the
 * report includes (chosen and captioned in the report, approved with it).
 * Monthly and other reports publish no photos.
 */
export function galleryPhotosOf(r: Pick<NarrativeReport, 'type' | 'photos'>): PortalReportPhoto[] {
  if (r.type !== 'weekly') return [];
  return (r.photos || [])
    .filter((p) => p.include && p.fileId && p.url)
    .map((p) => ({ fileId: p.fileId, url: p.url, caption: p.caption || '', date: p.date, ...(p.activity ? { activity: p.activity } : {}) }));
}

/**
 * Drive files to make private again when a report leaves the portal (or stops
 * including them): those not still shown by another published report or a
 * published photo publication.
 */
export function photosToWithdraw(
  ids: string[],
  others: { publishedReports: Pick<NarrativeReport, 'type' | 'photos'>[]; publishedPhotoFileIds: string[] }
): string[] {
  const still = new Set([...others.publishedReports.flatMap((x) => galleryPhotosOf(x).map((p) => p.fileId)), ...others.publishedPhotoFileIds]);
  return [...new Set(ids)].filter((id) => !still.has(id));
}
