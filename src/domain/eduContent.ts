/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * EDUCATIONAL CONTENT EPISODES — TIME-SENSITIVE
 *
 * Construction progress must trigger production awareness: for every educational episode the team
 * sees WHAT to film, WHEN (the construction window), WHO is involved and WHY it is time-sensitive.
 *
 * Sources (nothing duplicated):
 *   episodes 1–24 + Production Alignment (PortalProduction) → dates, cast, director, classification,
 *                                                             construction links, approvals, history
 *   eduSeed (Nov 27, 2026 meeting notes)                    → default topics, points, clarifications
 *   episodeProduction.edu / eduApproval                     → edits, clarification answers, checklist, approvals
 * Construction dates are references: a recommended window is never turned into a shoot date.
 */

import type { EduCheckKey, EduClarification, EduData, EduLibrary, EduLibraryStatus, EduTopicStatus, EduVisibility, EpisodeProduction } from '../types/index.ts';
import type { PortalProduction, PPEpisode, PPMilestone } from './productionAlignment.ts';
import { EDU_SEED, type EduSeed } from './eduSeed.ts';
import { addDays, diffDays, fmtDate, fmtRange, isValidIso } from './dates.ts';

export const EDU_FORMAT = {
  standard: { label: '3 minutes', parts: 'Educational segment 1:30 · Film / entertainment segment 1:30' },
  standalone: { label: 'Standalone', parts: 'Independent format — not bound to the 3-minute educational + film structure' },
};

export type EduLight = 'green' | 'yellow' | 'orange' | 'red' | 'gray';
export const EDU_LIGHT: Record<EduLight, { label: string; color: string }> = {
  green: { label: 'Ready / Completed', color: '#16a34a' },
  yellow: { label: 'Pending Confirmation', color: '#eab308' },
  orange: { label: 'Requires Coordination', color: '#f97316' },
  red: { label: 'Urgent / Construction Window Closing', color: '#dc2626' },
  gray: { label: 'Not Yet Started', color: '#9ca3af' },
};

export type DepStatus =
  | 'Upcoming Construction Activity'
  | 'Ready for Educational Shoot'
  | 'Shooting Coordination Required'
  | 'Construction Activity in Progress'
  | 'Last Opportunity to Shoot'
  | 'Construction Activity Completed'
  | 'Missed Shooting Window'
  | 'Milestone Not Linked'
  | 'Not Construction-Dependent';

export type EduProdStatus = 'Completed' | 'In Post-Production' | 'Scheduled' | 'Ready for Production' | 'In Preparation' | 'Pending Topic' | 'Not Started';

export interface EduCheck {
  key: string;
  group: 'Content' | 'Production' | 'Post-Production';
  label: string;
  done: boolean;
  auto: boolean;
  /** Editable key (stored) — undefined for automatic items. */
  edit?: { store: 'production' | 'edu'; key: string };
}

export interface EduEpisode {
  id: string;
  number: number;
  code: string;
  filmTitle: string;
  title: string;
  topic: string;
  description?: string;
  objective?: string;
  topicStatus: EduTopicStatus;
  format: 'standalone' | 'standard';
  points: string[];
  clarifications: EduClarification[];
  openClarifications: number;
  references: string[];
  techPerson?: string;
  techSuggested?: string;
  mentions?: string;
  siteCondition?: string;
  capture?: string;
  alertText?: string;
  dependencyNote?: string;
  classification: 'time' | 'flexible';
  classSuggested: boolean;
  linkSuggested: boolean;
  milestones: PPMilestone[];
  depStatus: DepStatus;
  window?: { start: string; end: string; name: string };
  director?: string;
  coordinator?: string;
  cast: PPEpisode['cast'];
  proposed?: { start: string; end: string };
  target?: { start: string; end: string };
  confirmed?: { start: string; end: string };
  actual?: { start: string; end: string };
  targetCompletion?: string;
  release?: string;
  scriptApproved?: { by: string; at: string };
  contentApproval: 'Not submitted' | 'Approved' | 'Revisions Requested';
  contentApprovalNote?: string;
  checklist: EduCheck[];
  readiness: { pct: number; content: number; production: number; post: number; ready: boolean; missing: string[] };
  status: EduProdStatus;
  light: EduLight;
  priority: 'HIGH' | 'MEDIUM' | 'NORMAL';
  reason: string;
  moved: PPEpisode['moved'];
  notes?: string;
  attachments: { fileId: string; title: string }[];
  history: PPEpisode['history'];
  episodeStatus: string;
  /** Client library visibility (manager-controlled). */
  visibility: EduVisibility;
  /** Educational library entry; `status` is Published only when the visibility is Published. */
  library: EduLibrary & { status: EduLibraryStatus; statusAuto: boolean };
}

export const EDU_VISIBILITY: Record<EduVisibility, { label: string; note: string }> = {
  internal: { label: 'Internal Only', note: 'Not shown to stakeholders' },
  stakeholder: { label: 'Stakeholder Approved', note: 'Listed in the client library; the video link stays hidden until published' },
  published: { label: 'Published', note: 'Listed in the client library with its video or learning material' },
};

/** Library status: Published only when released (visibility Published); otherwise the team's status or production progress. */
export function libraryStatus(visibility: EduVisibility, stored: EduLibraryStatus | undefined, prod: EduProdStatus, filmingStarted: boolean): { status: EduLibraryStatus; auto: boolean } {
  if (visibility === 'published') return { status: 'Published', auto: false };
  if (stored === 'Upcoming' || stored === 'In Progress') return { status: stored, auto: false };
  const inProgress = filmingStarted || prod === 'Completed' || prod === 'In Post-Production';
  return { status: inProgress ? 'In Progress' : 'Upcoming', auto: true };
}

const pct = (xs: EduCheck[]) => (xs.length ? Math.round((xs.filter((x) => x.done).length / xs.length) * 100) : 0);

/** Educational data for an episode: stored edits over the meeting-note defaults. */
export function eduData(number: number, stored?: EduData): { seed?: EduSeed; data: EduData } {
  const seed = EDU_SEED[number];
  const clar: EduClarification[] = stored?.clarifications || (seed?.clarifications || []).map((text, i) => ({ id: `c${i + 1}`, text, status: 'Open' as const }));
  return {
    seed,
    data: {
      ...stored,
      title: stored?.title ?? seed?.title,
      topicStatus: stored?.topicStatus ?? seed?.topicStatus ?? 'Pending',
      points: stored?.points ?? seed?.points ?? [],
      references: stored?.references ?? seed?.references ?? [],
      siteCondition: stored?.siteCondition ?? seed?.dependency?.siteCondition,
      clarifications: clar,
    },
  };
}

export function buildEdu(p: PortalProduction, records: EpisodeProduction[]): EduEpisode[] {
  const today = p.today;
  const recs = new Map(records.map((r) => [r.id, r]));
  const ms = new Map(p.milestones.map((m) => [m.id, m]));
  return p.episodes
    .filter((e) => e.code.startsWith('EP ') && e.number >= 1 && e.number <= 24)
    .map((e) => {
      const rec = recs.get(e.id);
      const { seed, data } = eduData(e.number, rec?.edu);
      const format = seed?.format || (e.number === 1 || e.number === 24 ? 'standalone' : 'standard');
      const milestones = e.milestoneIds.map((id) => ms.get(id)).filter((m): m is PPMilestone => !!m);
      const filmed = e.status === 'Completed' || !!data.checklist?.eduFootage || !!e.actual;

      // --- construction dependency (reference only)
      let depStatus: DepStatus;
      let window: EduEpisode['window'];
      if (e.classification !== 'time') depStatus = 'Not Construction-Dependent';
      else if (!milestones.length) depStatus = filmed ? 'Construction Activity Completed' : 'Milestone Not Linked';
      else {
        const open = milestones.filter((m) => m.status !== 'Completed' && (m.actualFinish || m.finish || '9999') >= today);
        const basis = (open.length ? open : milestones).slice().sort((a, b) => (a.actualStart || a.start || '').localeCompare(b.actualStart || b.start || ''))[0];
        const ws = basis.actualStart || basis.start || '';
        const we = basis.actualFinish || basis.finish || ws;
        if (ws) window = { start: ws, end: we >= ws ? we : ws, name: basis.name };
        const allDone = !open.length;
        if (allDone) depStatus = filmed ? 'Construction Activity Completed' : 'Missed Shooting Window';
        else if (window && window.start <= today) depStatus = diffDays(today, window.end) <= 3 ? 'Last Opportunity to Shoot' : 'Construction Activity in Progress';
        else if (window && diffDays(today, window.start) <= 21) depStatus = e.confirmed && e.readiness.ready ? 'Ready for Educational Shoot' : 'Shooting Coordination Required';
        else depStatus = 'Upcoming Construction Activity';
        if (filmed && !allDone) depStatus = 'Construction Activity Completed';
      }

      // --- readiness checklist
      const prodCheck = (k: string) => !!e.checklist.find((c) => c.id === k)?.done;
      const open = (data.clarifications || []).filter((c) => c.status === 'Open');
      const siteAuto = e.classification === 'time' && ['Ready for Educational Shoot', 'Construction Activity in Progress', 'Last Opportunity to Shoot'].includes(depStatus);
      const approval = rec?.eduApproval;
      const checklist: EduCheck[] = [
        { key: 'topic', group: 'Content', label: 'Topic confirmed', done: data.topicStatus === 'Confirmed', auto: true },
        { key: 'objective', group: 'Content', label: 'Main educational objective established', done: !!data.objective?.trim(), auto: true },
        { key: 'techVerified', group: 'Content', label: 'Technical information verified', done: !!data.checklist?.techVerified && !open.length, auto: false, edit: { store: 'edu', key: 'techVerified' } },
        { key: 'script', group: 'Content', label: 'Script prepared', done: prodCheck('script'), auto: false, edit: { store: 'production', key: 'script' } },
        { key: 'scriptApproved', group: 'Content', label: 'Script approved', done: !!approval?.script, auto: true },
        { key: 'cast', group: 'Production', label: 'Characters confirmed', done: prodCheck('cast'), auto: true },
        { key: 'director', group: 'Production', label: 'Director confirmed', done: !!rec?.directorConfirmed, auto: true },
        { key: 'proposed', group: 'Production', label: 'Shooting date proposed', done: !!(e.proposed || e.target || e.confirmed), auto: true },
        { key: 'confirmed', group: 'Production', label: 'Shooting date confirmed', done: !!e.confirmed, auto: true },
        { key: 'siteAccess', group: 'Production', label: 'Location / site condition ready', done: prodCheck('siteAccess') || siteAuto, auto: false, edit: { store: 'production', key: 'siteAccess' } },
        { key: 'camera', group: 'Production', label: 'Production equipment prepared', done: prodCheck('camera'), auto: false, edit: { store: 'production', key: 'camera' } },
        { key: 'eduFootage', group: 'Post-Production', label: 'Educational footage completed', done: !!data.checklist?.eduFootage, auto: false, edit: { store: 'edu', key: 'eduFootage' } },
        { key: 'filmSegment', group: 'Post-Production', label: format === 'standalone' ? 'Episode footage completed' : 'Film segment completed', done: !!data.checklist?.filmSegment, auto: false, edit: { store: 'edu', key: 'filmSegment' } },
        { key: 'editing', group: 'Post-Production', label: 'Editing completed', done: !!data.checklist?.editing, auto: false, edit: { store: 'edu', key: 'editing' } },
        { key: 'finalReview', group: 'Post-Production', label: 'Final review completed', done: !!data.checklist?.finalReview, auto: false, edit: { store: 'edu', key: 'finalReview' } },
        { key: 'approved', group: 'Post-Production', label: 'Episode approved', done: approval?.content?.status === 'Approved', auto: true },
        { key: 'published', group: 'Post-Production', label: 'Published / Archived', done: !!data.checklist?.published, auto: false, edit: { store: 'edu', key: 'published' } },
      ];
      const g = (n: EduCheck['group']) => checklist.filter((c) => c.group === n);
      const mandatory = [...g('Content'), ...g('Production')];
      const ready = mandatory.every((c) => c.done);
      const missing = mandatory.filter((c) => !c.done).map((c) => c.label);

      // --- production status
      const post = g('Post-Production');
      let status: EduProdStatus;
      if (data.checklist?.published || e.status === 'Completed') status = 'Completed';
      else if (post.some((c) => c.done)) status = 'In Post-Production';
      else if (ready) status = e.confirmed ? 'Scheduled' : 'Ready for Production';
      else if (e.confirmed) status = 'Scheduled';
      else if (data.topicStatus === 'Pending' || data.topicStatus === 'For Confirmation') status = mandatory.some((c) => c.done) ? 'In Preparation' : 'Pending Topic';
      else status = mandatory.some((c) => c.done) || data.topicStatus === 'Proposed' || data.topicStatus === 'For Clarification' ? 'In Preparation' : 'Not Started';

      // --- colour, priority and reason
      const sched = e.confirmed || e.target;
      const overdueTarget = !!data.targetCompletion && data.targetCompletion < today && status !== 'Completed';
      const delayed = milestones.some((m) => m.delayed);
      let light: EduLight;
      let reason: string;
      if (status === 'Completed') [light, reason] = ['green', 'Completed'];
      else if (depStatus === 'Missed Shooting Window') [light, reason] = ['red', `Construction activity completed without filming (${window?.name || milestones.map((m) => m.name).join('; ')})`];
      else if (depStatus === 'Last Opportunity to Shoot') [light, reason] = ['red', `Last opportunity — ${window?.name} ends ${fmtDate(window!.end)}`];
      else if (overdueTarget) [light, reason] = ['red', `Target completion ${fmtDate(data.targetCompletion)} has passed`];
      else if (e.classification === 'time' && (delayed || e.moved.length)) [light, reason] = ['orange', delayed ? 'Linked construction activity delayed' : 'Linked construction schedule changed'];
      else if (ready) [light, reason] = ['green', e.confirmed ? 'Ready — shoot confirmed' : 'Ready for production'];
      else if (open.length || depStatus === 'Shooting Coordination Required' || depStatus === 'Construction Activity in Progress' || depStatus === 'Milestone Not Linked')
        [light, reason] = ['orange', depStatus === 'Construction Activity in Progress' ? `${window?.name} in progress — film now` : open.length ? `${open.length} clarification${open.length === 1 ? '' : 's'} open` : depStatus];
      else if (status === 'Pending Topic' || status === 'Not Started') [light, reason] = ['gray', 'Topic not yet confirmed'];
      else [light, reason] = ['yellow', !e.confirmed && sched ? 'Shooting date awaiting confirmation' : 'Pending confirmation'];
      const priority: EduEpisode['priority'] = light === 'red' ? 'HIGH' : light === 'orange' || (sched && diffDays(today, sched.start) <= 14 && sched.end >= today) ? 'MEDIUM' : 'NORMAL';

      return {
        id: e.id,
        number: e.number,
        code: e.code,
        filmTitle: e.title,
        title: data.title || e.title,
        topic: data.topic || (seed ? seed.points[0] : e.topic),
        description: data.description,
        objective: data.objective,
        topicStatus: data.topicStatus!,
        format,
        points: data.points || [],
        clarifications: data.clarifications || [],
        openClarifications: open.length,
        references: data.references || [],
        techPerson: data.techPerson,
        techSuggested: seed?.techSuggested,
        mentions: seed?.mentions,
        siteCondition: data.siteCondition,
        capture: seed?.dependency?.capture,
        alertText: seed?.dependency?.alert,
        dependencyNote: data.dependencyNote,
        classification: e.classification,
        classSuggested: e.classAuto,
        linkSuggested: e.linkAuto,
        milestones,
        depStatus,
        window,
        director: e.director,
        coordinator: e.team.find((t) => t.role === 'coordinator')?.name,
        cast: e.cast,
        proposed: e.proposed,
        target: e.target,
        confirmed: e.confirmed,
        actual: e.actual,
        targetCompletion: isValidIso(data.targetCompletion) ? data.targetCompletion : undefined,
        release: e.release,
        scriptApproved: approval?.script,
        contentApproval: (approval?.content?.status || 'Not submitted') as EduEpisode['contentApproval'],
        contentApprovalNote: approval?.content?.note,
        checklist,
        readiness: { pct: pct(checklist), content: pct(g('Content')), production: pct(g('Production')), post: pct(post), ready, missing },
        status,
        light,
        priority,
        reason,
        moved: e.moved,
        notes: data.notes,
        attachments: data.attachments || [],
        history: e.history,
        episodeStatus: e.episodeStatus,
        visibility: rec?.eduVisibility || 'internal',
        library: (() => {
          const vis = rec?.eduVisibility || 'internal';
          const started = filmed || (!!e.confirmed && e.confirmed.start <= today);
          const ls = libraryStatus(vis, data.library?.status, status, started);
          const lib = data.library || {};
          return {
            ...(lib.category?.trim() ? { category: lib.category.trim() } : {}),
            ...(lib.summary?.trim() ? { summary: lib.summary.trim() } : {}),
            ...(validUrl(lib.thumbnail || '') ? { thumbnail: lib.thumbnail!.trim() } : {}),
            ...(validUrl(lib.video || '') ? { video: lib.video!.trim() } : {}),
            ...(isValidIso(lib.publishedOn) ? { publishedOn: lib.publishedOn } : {}),
            status: ls.status,
            statusAuto: ls.auto,
          };
        })(),
      };
    })
    .sort((a, b) => a.number - b.number);
}

export function eduKpis(list: EduEpisode[], today: string) {
  return {
    total: list.length,
    confirmedTopics: list.filter((e) => e.topicStatus === 'Confirmed').length,
    pendingClarification: list.filter((e) => e.openClarifications > 0 || e.topicStatus === 'Pending' || e.topicStatus === 'For Confirmation').length,
    ready: list.filter((e) => e.readiness.ready && e.status !== 'Completed').length,
    scheduled: list.filter((e) => !!e.confirmed && e.status !== 'Completed').length,
    completed: list.filter((e) => e.status === 'Completed').length,
    timeSensitive: list.filter((e) => e.classification === 'time').length,
    overdue: list.filter((e) => e.status !== 'Completed' && (e.depStatus === 'Missed Shooting Window' || (!!e.targetCompletion && e.targetCompletion < today) || (!!(e.confirmed || e.target) && (e.confirmed || e.target)!.end < today && !e.actual))).length,
    readiness: list.length ? Math.round(list.reduce((s, e) => s + e.readiness.pct, 0) / list.length) : 0,
    content: list.length ? Math.round(list.reduce((s, e) => s + e.readiness.content, 0) / list.length) : 0,
    production: list.length ? Math.round(list.reduce((s, e) => s + e.readiness.production, 0) / list.length) : 0,
    post: list.length ? Math.round(list.reduce((s, e) => s + e.readiness.post, 0) / list.length) : 0,
  };
}

// ---------------------------------------------------------------------------
// Alerts (6 triggers) — derived from the current records
// ---------------------------------------------------------------------------
export type EduTrigger = 'milestone' | 'coordination' | 'change' | 'lastChance' | 'missed' | 'technical';
export const TRIGGER_LABEL: Record<EduTrigger, string> = {
  milestone: 'Upcoming construction milestone',
  coordination: 'Shooting coordination required',
  change: 'Construction schedule change',
  lastChance: 'Last opportunity to shoot',
  missed: 'Missed shooting window',
  technical: 'Pending technical clarification',
};
export interface EduAlert {
  key: string;
  trigger: EduTrigger;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'NORMAL';
  episodeId: string;
  episode: string;
  milestone?: string;
  reason: string;
  action: string;
  responsible: string;
  targetDate?: string;
}

export function eduAlerts(list: EduEpisode[], today: string): EduAlert[] {
  const out: EduAlert[] = [];
  list.forEach((e) => {
    if (e.status === 'Completed') return;
    const name = `${e.code} — ${e.title}`;
    const ms = e.milestones.map((m) => m.name).join('; ') || undefined;
    const coord = e.coordinator || 'Production coordinator';
    const team = [e.director ? `Director ${e.director}` : 'Director', coord, e.cast.length ? `${e.cast.length} character${e.cast.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ');
    if (e.depStatus === 'Missed Shooting Window')
      out.push({
        key: `edu:missed:${e.id}:${e.window?.end || ''}`,
        trigger: 'missed',
        priority: 'HIGH',
        episodeId: e.id,
        episode: name,
        milestone: ms,
        reason: `The required construction activity has been completed without filming.`,
        action: 'Production review: decide on a reshoot, available footage or a revised topic.',
        responsible: e.director ? `Director ${e.director}` : 'Director',
        targetDate: today,
      });
    if (e.depStatus === 'Last Opportunity to Shoot')
      out.push({
        key: `edu:last:${e.id}:${e.window?.end}`,
        trigger: 'lastChance',
        priority: 'CRITICAL',
        episodeId: e.id,
        episode: name,
        milestone: ms,
        reason: `${e.window?.name} is under way and ends ${fmtDate(e.window?.end)}. ${e.alertText || 'The site condition may soon be covered or completed.'}`,
        action: e.confirmed ? `Film on the confirmed date (${fmtRange(e.confirmed.start, e.confirmed.end)}) or earlier.` : 'Confirm a shooting date immediately.',
        responsible: team,
        targetDate: e.window?.end,
      });
    if (e.classification === 'time')
      e.milestones
        .filter((m) => m.start && m.status !== 'Completed' && diffDays(today, m.start) >= 0 && diffDays(today, m.start) <= 14)
        .forEach((m) =>
          out.push({
            key: `edu:ms:${e.id}:${m.id}:${m.start}`,
            trigger: 'milestone',
            priority: diffDays(today, m.start!) <= 3 ? 'HIGH' : 'MEDIUM',
            episodeId: e.id,
            episode: name,
            milestone: m.name,
            reason: `${m.name} starts ${fmtDate(m.start)}${m.confirmed ? '' : ' (projected)'}. ${e.capture || ''}`.trim(),
            action: e.alertText || 'Plan the educational shoot around this construction activity.',
            responsible: coord,
            targetDate: addDays(m.start!, -3) < today ? today : addDays(m.start!, -3),
          })
        );
    if (e.classification === 'time' && (e.moved.length || e.milestones.some((m) => m.delayed)))
      out.push({
        key: `edu:chg:${e.id}:${e.moved.map((m) => m.to).join(',')}:${e.milestones.filter((m) => m.delayed).map((m) => m.finish).join(',')}`,
        trigger: 'change',
        priority: 'HIGH',
        episodeId: e.id,
        episode: name,
        milestone: ms,
        reason: e.moved.length ? `Construction schedule moved: ${e.moved.map((m) => `${m.name} ${m.from || ''} → ${m.to || ''}`).join('; ')}.` : `Linked construction activity delayed: ${e.milestones.filter((m) => m.delayed).map((m) => m.name).join('; ')}.`,
        action: 'Director to review the shooting date against the revised construction schedule.',
        responsible: e.director ? `Director ${e.director}` : 'Director',
        targetDate: today,
      });
    const sched = e.proposed || e.target;
    const needsDate = (sched && !e.confirmed && sched.end >= today && diffDays(today, sched.start) <= 30) || e.depStatus === 'Shooting Coordination Required';
    if (needsDate)
      out.push({
        key: `edu:coord:${e.id}:${sched?.start || e.window?.start || ''}`,
        trigger: 'coordination',
        priority: e.depStatus === 'Shooting Coordination Required' ? 'HIGH' : 'MEDIUM',
        episodeId: e.id,
        episode: name,
        milestone: ms,
        reason: sched ? `Shooting date ${fmtRange(sched.start, sched.end)} is not yet confirmed.` : `${e.window?.name} starts ${fmtDate(e.window?.start)} and no shooting date is proposed.`,
        action: sched ? 'Director to confirm the date; characters to confirm availability.' : 'Production team to propose a shooting date within the construction window.',
        responsible: team,
        targetDate: sched ? addDays(sched.start, -7) < today ? today : addDays(sched.start, -7) : e.window ? addDays(e.window.start, -7) < today ? today : addDays(e.window.start, -7) : today,
      });
    if (e.openClarifications)
      out.push({
        key: `edu:tech:${e.id}:${e.openClarifications}`,
        trigger: 'technical',
        priority: e.classification === 'time' && e.window && diffDays(today, e.window.start) <= 21 ? 'HIGH' : 'NORMAL',
        episodeId: e.id,
        episode: name,
        milestone: ms,
        reason: `${e.openClarifications} open item${e.openClarifications === 1 ? '' : 's'}: ${e.clarifications.filter((c) => c.status === 'Open').map((c) => c.text).slice(0, 2).join(' · ')}${e.openClarifications > 2 ? ' …' : ''}`,
        action: 'Technical resource person to verify the information and answer the clarifications.',
        responsible: e.techPerson || e.clarifications.find((c) => c.status === 'Open' && c.assignedTo)?.assignedTo || 'Technical resource person (not yet assigned)',
        targetDate: sched ? (addDays(sched.start, -10) < today ? today : addDays(sched.start, -10)) : addDays(today, 7),
      });
  });
  const rank = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, NORMAL: 3 };
  return out.sort((a, b) => rank[a.priority] - rank[b.priority] || (a.targetDate || '9999').localeCompare(b.targetDate || '9999'));
}

// ---------------------------------------------------------------------------
// Report data (PDF / Excel)
// ---------------------------------------------------------------------------
export function eduReport(list: EduEpisode[], today: string) {
  const k = eduKpis(list, today);
  const upcoming = list
    .filter((e) => e.status !== 'Completed' && (e.confirmed || e.proposed || e.target) && (e.confirmed || e.proposed || e.target)!.end >= today)
    .sort((a, b) => (a.confirmed || a.proposed || a.target)!.start.localeCompare((b.confirmed || b.proposed || b.target)!.start));
  const chars = new Map<string, { name: string; actor?: string; episodes: string[]; available: number; pending: number; unavailable: number }>();
  list
    .filter((e) => e.status !== 'Completed')
    .forEach((e) =>
      e.cast.forEach((c) => {
        const cur = chars.get(c.id) || { name: c.name, actor: c.actor, episodes: [], available: 0, pending: 0, unavailable: 0 };
        cur.episodes.push(e.code);
        if (c.availability === 'Available') cur.available++;
        else if (c.availability === 'Unavailable') cur.unavailable++;
        else cur.pending++;
        chars.set(c.id, cur);
      })
    );
  return {
    k,
    upcoming,
    timeSensitive: list.filter((e) => e.classification === 'time'),
    clarifications: list.flatMap((e) => e.clarifications.filter((c) => c.status === 'Open').map((c) => ({ e, c }))),
    characters: [...chars.values()].sort((a, b) => b.episodes.length - a.episodes.length || a.name.localeCompare(b.name)),
    missed: list.filter((e) => e.depStatus === 'Missed Shooting Window' || e.depStatus === 'Last Opportunity to Shoot' || e.light === 'red'),
    accomplishments: list.flatMap((e) => e.checklist.filter((c) => c.done && (c.group === 'Post-Production' || c.key === 'topic' || c.key === 'scriptApproved')).map((c) => `${e.code}: ${c.label}`)),
    alerts: eduAlerts(list, today),
  };
}

const xml = (s: unknown) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);
/** Excel workbook (SpreadsheetML 2003 — opens in Excel, no extra library). */
export function eduWorkbook(list: EduEpisode[], today: string): string {
  const r = eduReport(list, today);
  const sheet = (name: string, head: string[], rows: (string | number)[][]) =>
    `<Worksheet ss:Name="${xml(name)}"><Table>${[head, ...rows]
      .map((row, i) => `<Row>${row.map((v) => `<Cell${i === 0 ? ' ss:StyleID="h"' : ''}><Data ss:Type="${typeof v === 'number' ? 'Number' : 'String'}">${xml(v)}</Data></Cell>`).join('')}</Row>`)
      .join('')}</Table></Worksheet>`;
  const d = (x?: { start: string; end: string }) => (x ? fmtRange(x.start, x.end) : '');
  return `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="h"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#1E1B4B" ss:Pattern="Solid"/></Style></Styles>
${sheet('Summary', ['Measure', 'Value'], [
  ['Report date', fmtDate(today)],
  ['Total episodes', r.k.total],
  ['Confirmed topics', r.k.confirmedTopics],
  ['Pending clarification', r.k.pendingClarification],
  ['Ready for production', r.k.ready],
  ['Scheduled for shooting', r.k.scheduled],
  ['Completed', r.k.completed],
  ['Time-sensitive', r.k.timeSensitive],
  ['Overdue production requirements', r.k.overdue],
  ['Average readiness %', r.k.readiness],
])}
${sheet(
  'Episodes',
  ['Episode', 'Educational title', 'Film title', 'Format', 'Topic status', 'Classification', 'Construction milestone', 'Dependency status', 'Director', 'Technical resource', 'Characters', 'Proposed shoot', 'Confirmed shoot', 'Target completion', 'Production status', 'Content approval', 'Readiness %', 'Open clarifications'],
  list.map((e) => [
    e.code,
    e.title,
    e.filmTitle,
    e.format === 'standalone' ? 'Standalone' : '3 min (1:30 educational + 1:30 film)',
    e.topicStatus,
    e.classification === 'time' ? 'Time-sensitive' : 'Non-time-sensitive',
    e.milestones.map((m) => m.name).join('; '),
    e.depStatus,
    e.director || '',
    e.techPerson || '',
    e.cast.map((c) => c.name).join(', '),
    d(e.proposed || e.target),
    d(e.confirmed),
    e.targetCompletion ? fmtDate(e.targetCompletion) : '',
    e.status,
    e.contentApproval,
    e.readiness.pct,
    e.openClarifications,
  ])
)}
${sheet(
  'Time-Sensitive',
  ['Episode', 'Title', 'Construction activity', 'Window', 'Dependency status', 'What to capture', 'Site condition', 'Alert'],
  r.timeSensitive.map((e) => [e.code, e.title, e.milestones.map((m) => m.name).join('; ') || 'Not linked', d(e.window), e.depStatus, e.capture || '', e.siteCondition || '', e.alertText || ''])
)}
${sheet('Upcoming Shoots', ['Episode', 'Title', 'Date', 'Confirmed', 'Characters', 'Director'], r.upcoming.map((e) => [e.code, e.title, d(e.confirmed || e.proposed || e.target), e.confirmed ? 'Yes' : 'No', e.cast.map((c) => c.name).join(', '), e.director || '']))}
${sheet('Clarifications', ['Episode', 'Item', 'Assigned to'], r.clarifications.map(({ e, c }) => [e.code, c.text, c.assignedTo || e.techPerson || '']))}
${sheet('Characters', ['Character', 'Actor / actress', 'Episodes', 'Available', 'Pending', 'Unavailable'], r.characters.map((c) => [c.name, c.actor || '', c.episodes.join(', '), c.available, c.pending, c.unavailable]))}
${sheet('Alerts', ['Priority', 'Trigger', 'Episode', 'Milestone', 'Reason', 'Required action', 'Responsible', 'Target date'], r.alerts.map((a) => [a.priority, TRIGGER_LABEL[a.trigger], a.episode, a.milestone || '', a.reason, a.action, a.responsible, a.targetDate ? fmtDate(a.targetDate) : '']))}
</Workbook>`;
}

export function validUrl(s: string): boolean {
  try {
    const u = new URL(s.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export type { EduCheckKey };
