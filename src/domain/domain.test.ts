/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Run: npm test
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_SCOPES,
  INITIAL_MILESTONES,
  INITIAL_CONCRETE_POURS,
  INITIAL_EPISODES,
  INITIAL_OVERRIDES,
  INITIAL_CHARACTERS,
} from '../db/seedData.ts';
import { buildRegister, plannedPercentAt, resolveMeta, scopeKey, legacyScopeKey } from './register.ts';
import { computeMetrics, criticalPath, plannedCurve } from './metrics.ts';
import { buildAlignment } from './alignment.ts';
import { buildAttention, buildOutlook } from './attention.ts';
import { buildWeeklyContent, buildMonthlyContent, reportToCsv } from './reports.ts';
import { validateActivityEdit, findDuplicates, dataHealthCheck, makeSnapshot } from './validation.ts';
import { weekRange, monthRange, toScopeDateText, addDays } from './dates.ts';
import { parseDateWindow, toIsoDate } from '../utils/calculations.ts';

const TODAY = '2026-11-12';
const input = {
  scopes: INITIAL_SCOPES,
  milestones: INITIAL_MILESTONES,
  pours: INITIAL_CONCRETE_POURS,
  episodes: INITIAL_EPISODES,
  activities: [],
  overrides: INITIAL_OVERRIDES,
  characters: INITIAL_CHARACTERS,
};

test('register contains exactly one record per source record with unique IDs', () => {
  const reg = buildRegister(input, TODAY);
  const expected = INITIAL_SCOPES.length + INITIAL_MILESTONES.length + INITIAL_CONCRETE_POURS.length + INITIAL_EPISODES.length;
  assert.equal(reg.length, expected);
  assert.equal(new Set(reg.map((r) => r.id)).size, reg.length);
});

test('legacy override keys are merged into the stable key (no lost assignments)', () => {
  const s = INITIAL_SCOPES.find((x) => x.name === 'Column pedestal reinforcement & formworks')!;
  const meta = resolveMeta(INITIAL_OVERRIDES, scopeKey(s), [legacyScopeKey(s)]);
  assert.equal(meta.owner, 'Engr. Richard and Engr. Sandree');
  const reg = buildRegister(input, TODAY);
  assert.equal(reg.find((r) => r.sourceId === s.id)!.owner, 'Engr. Richard and Engr. Sandree');
});

test('status derivation: overdue unfinished scope is Delayed, 100% is Completed', () => {
  const reg = buildRegister(input, TODAY);
  const pedestal = reg.find((r) => r.name === 'Column pedestal reinforcement & formworks')!;
  assert.equal(pedestal.status, 'Delayed');
  const mob = reg.find((r) => r.name === 'Site mobilization / layout')!;
  assert.equal(mob.status, 'Completed');
  const future = reg.find((r) => r.name === 'Wall assembly works' && r.floor === '3F')!;
  assert.equal(future.status, 'Upcoming');
});

test('physical accomplishment equals working-day weighted average of scope progress', () => {
  const reg = buildRegister(input, TODAY);
  const m = computeMetrics(reg, INITIAL_MILESTONES, TODAY);
  const tw = INITIAL_SCOPES.reduce((s, x) => s + x.workingDays, 0);
  const manual = INITIAL_SCOPES.reduce((s, x) => s + x.workingDays * x.percentComplete, 0) / tw;
  assert.ok(Math.abs(m.actualPct - Math.round(manual * 10) / 10) < 0.11);
  assert.ok(m.plannedPct >= 0 && m.plannedPct <= 100);
  assert.equal(Math.round((m.actualPct - m.plannedPct) * 10) / 10, m.variancePct);
  assert.equal(m.targetCompletion, '2027-04-30');
});

test('planned percent uses working days and baseline window', () => {
  assert.equal(plannedPercentAt('2026-10-05', '2026-10-10', '2026-10-04'), 0);
  assert.equal(plannedPercentAt('2026-10-05', '2026-10-10', '2026-10-10'), 100);
  assert.equal(Math.round(plannedPercentAt('2026-10-05', '2026-10-10', '2026-10-07')), 50);
});

test('baseline is preserved: revised dates move the current schedule but not the plan', () => {
  const s = INITIAL_SCOPES[7];
  const ov = { ...INITIAL_OVERRIDES, [scopeKey(s)]: { key: scopeKey(s), baselineStart: '2026-11-16', baselineFinish: '2026-11-16', revisionCount: 1 } };
  const revised = { ...s, dateText: 'November 20, 2026' };
  const reg = buildRegister({ ...input, scopes: INITIAL_SCOPES.map((x) => (x.id === s.id ? revised : x)), overrides: ov }, TODAY);
  const r = reg.find((x) => x.sourceId === s.id)!;
  assert.equal(r.plannedFinish, '2026-11-16');
  assert.equal(r.finish, '2026-11-20');
  assert.equal(r.slipDays, 4);
});

test('alignment never mutates the register and classifies every episode', () => {
  const reg = buildRegister(input, TODAY);
  const before = JSON.stringify(reg);
  const rows = buildAlignment(reg, TODAY);
  assert.equal(JSON.stringify(reg), before);
  assert.equal(rows.length, INITIAL_EPISODES.length);
  const b = rows.find((r) => r.episode.episodeStatus === 'Completed');
  assert.equal(b?.classification, 'Completed');
  // Episode 5 documents excavation (done in Oct) but shoots Nov 14 → flagged
  const ep5 = rows.find((r) => r.episode.name.startsWith('Ep 5'))!;
  assert.ok(ep5.alerts.some((a) => a.type === 'misaligned'));
});

test('attention list flags delayed items and unassigned work', () => {
  const reg = buildRegister(input, TODAY);
  const att = buildAttention(reg, [], buildAlignment(reg, TODAY), TODAY);
  assert.ok(att.some((a) => a.category === 'Overdue' || a.category === 'Critical delay'));
  assert.ok(att.every((a, i) => i === 0 || ['critical', 'warn', 'info'].indexOf(att[i - 1].severity) <= ['critical', 'warn', 'info'].indexOf(a.severity)));
});

test('outlook distinguishes confirmed, tentative, target and at-risk', () => {
  const reg = buildRegister(input, TODAY);
  const out = buildOutlook(reg, buildAlignment(reg, TODAY), '2026-12-01', '2026-12-31', TODAY);
  assert.ok(out.length > 0);
  const classes = new Set(out.map((o) => o.outlook));
  assert.ok(classes.has('Management target'));
});

test('weekly and monthly reports are data-driven and export to CSV', () => {
  const reg = buildRegister(input, TODAY);
  const w = buildWeeklyContent(reg, INITIAL_MILESTONES, [], [], TODAY, TODAY);
  assert.equal(w.periodStart, '2026-11-09');
  assert.equal(w.periodEnd, '2026-11-15');
  assert.equal(w.progressGain, null); // no snapshots → not fabricated
  const m = buildMonthlyContent(reg, INITIAL_MILESTONES, [], [], [], TODAY, TODAY);
  assert.equal(m.monthKey, '2026-11');
  assert.ok(m.weekly.length >= 4);
  const csv = reportToCsv(m, 'Monthly');
  assert.ok(csv.startsWith('Report,'));
});

test('snapshots feed progress gain without inventing history', () => {
  const reg = buildRegister(input, TODAY);
  const metrics = computeMetrics(reg, INITIAL_MILESTONES, TODAY);
  const snap = { ...makeSnapshot(metrics, reg, 'test', '2026-11-08'), actualPct: metrics.actualPct - 2 };
  const w = buildWeeklyContent(reg, INITIAL_MILESTONES, [], [snap], TODAY, TODAY);
  assert.equal(w.progressStart.source, 'snapshot');
  assert.equal(w.progressGain, 2);
});

test('validation rejects inverted dates and future actuals', () => {
  assert.ok(validateActivityEdit({ name: 'x', start: '2026-11-10', finish: '2026-11-01' }, TODAY).errors.length > 0);
  assert.ok(validateActivityEdit({ name: 'x', actualFinish: '2027-01-01' }, TODAY).errors.length > 0);
  assert.equal(validateActivityEdit({ name: 'x', start: '2026-11-01', finish: '2026-11-10', progress: 50, actualStart: '2026-11-01', owner: 'A' }, TODAY).errors.length, 0);
  const reg = buildRegister(input, TODAY);
  assert.ok(findDuplicates(reg, 'Site mobilization / layout', '2026-10-05', '2026-10-06').length >= 1);
  const findings = dataHealthCheck({ ...input, activities: [], register: reg });
  assert.ok(!findings.some((f) => f.area === 'Unique IDs'));
});

test('critical path is empty without declared dependencies (nothing guessed)', () => {
  const reg = buildRegister(input, TODAY);
  assert.deepEqual(criticalPath(reg), []);
  const withDeps = reg.map((r, i) => (i > 0 && r.kind === 'scope' && i < 5 ? { ...r, dependsOn: [reg[i - 1].id] } : r));
  assert.ok(criticalPath(withDeps).length >= 2);
});

test('date helpers and scope date text round-trip', () => {
  assert.deepEqual(weekRange('2026-11-12'), { start: '2026-11-09', end: '2026-11-15' });
  assert.equal(monthRange('2026-12-31').key, '2026-12');
  for (const [s, e] of [['2026-11-14', '2026-11-20'], ['2027-01-29', '2027-02-11'], ['2026-12-01', '2027-01-09'], ['2026-11-16', '2026-11-16']]) {
    const w = parseDateWindow(toScopeDateText(s, e))!;
    assert.equal(toIsoDate(w[0]), s);
    assert.equal(toIsoDate(w[1]), e);
  }
  const curve = plannedCurve(buildRegister(input, TODAY), '2026-10-05', '2027-04-30');
  assert.equal(curve[0].planned >= 0, true);
  assert.equal(curve[curve.length - 1].planned, 100);
});

// ---------------- Portal publishing & sanitization ----------------
import { buildPortalSnapshot, sanitizeReport, canTransition, nextTransitions, transitionPublication } from './portal.ts';
import { audienceOf } from '../auth/roles.ts';

test('portal snapshot contains construction data only and no internal fields', () => {
  const reg = buildRegister(input, TODAY);
  const m = computeMetrics(reg, INITIAL_MILESTONES, TODAY);
  const snap = buildPortalSnapshot(reg, INITIAL_MILESTONES, m, TODAY);
  const json = JSON.stringify(snap);
  // No responsible persons, remarks or episode/production content
  assert.ok(!json.includes('Engr. Richard'), 'owner names must not be published');
  assert.ok(!json.includes('Direk'), 'production directors must not be published');
  assert.ok(!/"owner"|"remarks"|"concern"|"correctiveAction"|"supporting"/.test(json));
  assert.ok(!snap.ongoing.concat(snap.upcoming, snap.completed).some((i) => /^Ep \d|B-ROLLS/.test(i.name)));
  assert.equal(snap.actualPct, m.actualPct);
  assert.equal(snap.milestones.length, INITIAL_MILESTONES.length);
  assert.ok(snap.milestones.every((x) => ['Confirmed', 'Tentative', 'Target'].includes(x.commitment)));
});

test('only approved (frozen) reports can be sanitized for the portal, and owners/issues are stripped', () => {
  const reg = buildRegister(input, TODAY);
  const content = buildMonthlyContent(reg, INITIAL_MILESTONES, [], [], [], TODAY, TODAY);
  const base = { id: 'M-2026-11', type: 'monthly' as const, periodStart: content.periodStart, periodEnd: content.periodEnd, title: 'Monthly', narrative: { executiveSummary: 'Summary', recommendations: 'INTERNAL RECO', issues: 'INTERNAL ISSUE' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '' };
  assert.throws(() => sanitizeReport({ ...base, status: 'draft' }));
  const pub = sanitizeReport({ ...base, status: 'approved', frozen: content });
  const json = JSON.stringify(pub);
  assert.ok(!json.includes('Engr. Richard'));
  assert.ok(!json.includes('INTERNAL RECO') && !json.includes('INTERNAL ISSUE'));
  assert.ok(!json.includes('Direk'));
  assert.equal(pub.executiveSummary, 'Summary');
});

test('publishing workflow enforces roles and order', () => {
  assert.ok(canTransition('draft', 'review', 'engineer'));
  assert.ok(!canTransition('review', 'approved', 'engineer'));
  assert.ok(canTransition('review', 'approved', 'manager'));
  assert.ok(!canTransition('draft', 'published', 'admin'), 'cannot skip review/approval');
  assert.ok(canTransition('approved', 'published', 'admin'));
  assert.ok(!canTransition('approved', 'published', 'client'));
  assert.deepEqual(nextTransitions('published').map((t) => t.to), ['archived']);
  const p = transitionPublication({ id: 'X', kind: 'update', title: 't', status: 'draft', payload: {}, history: [], createdAt: '', createdBy: '', updatedAt: '', updatedBy: '' }, 'review', 'Ana');
  assert.equal(p.status, 'review');
  assert.equal(p.history[0].from, 'draft');
  assert.equal(p.history[0].by, 'Ana');
});

test('role routing: guests, pending, internal and external audiences', () => {
  const u = (role: any, status: any = 'active', id = 'u1') => ({ id, name: 'x', email: 'x', role, status, createdAt: '' });
  assert.equal(audienceOf(u('viewer', 'active', 'viewer_guest')), 'guest');
  assert.equal(audienceOf(u('pending', 'pending')), 'pending');
  assert.equal(audienceOf(u('client', 'revoked')), 'pending');
  assert.equal(audienceOf(u('engineer')), 'internal');
  assert.equal(audienceOf(u('viewer')), 'internal');
  assert.equal(audienceOf(u('owner')), 'external');
  assert.equal(audienceOf(u('executive')), 'external');
});

// ---------------- Notifications, executive dashboard, calendar forecast ----------------
import { buildNotifications, notifScope, isAssignedTo } from './notifications.ts';
import { buildCalendar, buildForecast } from './calendarEvents.ts';
import { execKpis, streamHealth, ownerPerformance } from './executive.ts';
import { manilaIso, todayIso as todayManila } from './dates.ts';

const reg2 = () => buildRegister(input, TODAY);
const admin = { name: 'Stephen', email: 'stephen@example.com', role: 'admin' as const };

test('dates: "today" is the Asia/Manila calendar date and weeks start on Monday', () => {
  // 2026-11-12 17:30 UTC is already Nov 13 in Manila (UTC+8)
  assert.equal(manilaIso(new Date('2026-11-12T17:30:00Z')), '2026-11-13');
  assert.equal(todayManila(new Date('2026-11-12T15:59:00Z')), '2026-11-12');
  assert.equal(weekRange('2026-11-15').start, '2026-11-09'); // Sunday → previous Monday
});

test('notifications: milestone due today is MEDIUM "due", overdue milestone is CRITICAL', () => {
  const r = reg2();
  const target = r.find((x) => x.kind === 'milestone' && x.status !== 'Completed' && x.finish && x.finish > TODAY)!;
  const dueToday = buildNotifications({ register: r, viewer: admin, today: target.finish! });
  const due = dueToday.find((n) => n.type === 'due' && n.activityId === target.id)!;
  assert.ok(due, 'due-today notification exists');
  assert.equal(due.priority, 'MEDIUM');
  assert.match(due.detail, /Due today/);

  const later = buildNotifications({ register: buildRegister(input, addDays(target.finish!, 2)), viewer: admin, today: addDays(target.finish!, 2) });
  const over = later.find((n) => n.type === 'overdue' && n.activityId === target.id)!;
  assert.ok(over, 'overdue notification exists');
  assert.equal(over.priority, 'CRITICAL');
  // Critical items sort first
  assert.equal(later[0].priority, 'CRITICAL');
});

test('notifications: preferences switch types off and set the lead time', () => {
  const r = reg2();
  const all = buildNotifications({ register: r, viewer: admin, today: TODAY, prefs: { off: {}, leadDays: 30 } });
  const none = buildNotifications({ register: r, viewer: admin, today: TODAY, prefs: { off: { due: true }, leadDays: 30 } });
  assert.ok(all.some((n) => n.type === 'due'));
  assert.ok(!none.some((n) => n.type === 'due'));
  const short = buildNotifications({ register: r, viewer: admin, today: TODAY, prefs: { off: {}, leadDays: 0 } });
  assert.ok(short.filter((n) => n.type === 'due').length <= all.filter((n) => n.type === 'due').length);
});

test('notifications: role scope — viewer read-only sees project items, staff only assigned items', () => {
  const r = reg2();
  assert.equal(notifScope('viewer'), 'readonly');
  assert.equal(notifScope('staff'), 'assigned');
  assert.equal(notifScope('manager'), 'all');
  const viewer = buildNotifications({ register: r, viewer: { name: 'Guest Viewer', email: 'v@example.com', role: 'viewer' }, today: TODAY });
  const adminList = buildNotifications({ register: r, viewer: admin, today: TODAY });
  assert.equal(viewer.filter((n) => n.activityId).length, adminList.filter((n) => n.activityId).length);
  const staff = buildNotifications({ register: r, viewer: { name: 'Richard Santos', email: 'rs@example.com', role: 'engineer' }, today: TODAY });
  assert.ok(staff.every((n) => !n.activityId || isAssignedTo(r.find((x) => x.id === n.activityId)!, { name: 'Richard Santos', email: 'rs@example.com', role: 'engineer' })));
  const nobody = buildNotifications({ register: r, viewer: { name: 'Zed Q', email: 'zq@example.com', role: 'staff' }, today: TODAY });
  assert.equal(nobody.length, 0);
});

test('empty project: dashboard, notifications and forecast handle no records', () => {
  assert.deepEqual(buildNotifications({ register: [], viewer: admin, today: TODAY }), []);
  const k = execKpis([], TODAY);
  assert.equal(k.activeStreams.length, 0);
  assert.equal(k.onTime.pct, null);
  assert.deepEqual(streamHealth([], TODAY), []);
  assert.deepEqual(ownerPerformance([], TODAY), []);
  const f = buildForecast(buildCalendar({ register: [], today: TODAY }), TODAY);
  assert.equal(f.counts.d60, 0);
  assert.equal(f.weeks.length, 9);
  assert.ok(f.weeks.every((w) => !w.overloaded));
});

test('forecast: 60-day window, Monday weeks, counts are cumulative and no-owner items flagged', () => {
  const items = buildCalendar({ register: reg2(), today: TODAY });
  const f = buildForecast(items, TODAY);
  assert.ok(f.counts.d7 <= f.counts.d14 && f.counts.d14 <= f.counts.d30 && f.counts.d30 <= f.counts.d60);
  f.weeks.forEach((w) => assert.equal(new Date(w.start + 'T00:00:00').getDay(), 1));
  const grouped = f.groups.reduce((a, g) => a + g.items.length, 0);
  assert.equal(grouped, f.counts.d60);
  assert.ok(f.noOwner.every((i) => !i.owner));
  const past = buildForecast(items, TODAY, true);
  assert.equal(past.to, TODAY);
});

// ---------------- Client-first platform: roles, modules, portal tiers ----------------
import { canOpenModule, landingModule, canReadPortalDocuments } from '../auth/roles.ts';
import { PUBLIC_PORTAL_KINDS } from './portal.ts';
import { readFileSync } from 'node:fs';

const mkUser = (role: any, id = 'u1') => ({ id, name: 'U', email: 'u@example.com', role, status: 'active' as const, createdAt: '2026-01-01' });

test('roles: internal users land on their dashboard and see only their modules', () => {
  assert.equal(landingModule('admin'), 'command');
  assert.equal(landingModule('manager'), 'command');
  assert.equal(landingModule('engineer'), 'calendar');
  assert.equal(landingModule('production'), 'prodcal');
  assert.equal(landingModule('staff'), 'tracker');
  assert.ok(canOpenModule('admin', 'publishing') && canOpenModule('manager', 'publishing'));
  assert.ok(!canOpenModule('engineer', 'publishing') && canOpenModule('engineer', 'procurement'));
  for (const r of ['admin', 'manager', 'engineer', 'production', 'staff', 'viewer'] as const) assert.ok(!canOpenModule(r, 'finance'), 'Budget & Expenses removed');
  assert.ok(!canOpenModule('production', 'construction') && canOpenModule('production', 'calendar'));
  assert.ok(!canOpenModule('staff', 'publishing'));
  assert.ok(!canOpenModule('viewer', 'publishing'));
  for (const r of ['owner', 'executive', 'client', 'stakeholder', 'pending'] as const) assert.ok(!canOpenModule(r, 'command'));
});

test('portal tiers: public sees dashboard content, Owner/Executive/internal also see documents', () => {
  assert.ok(!PUBLIC_PORTAL_KINDS.includes('document'));
  assert.equal(audienceOf({ ...mkUser('viewer'), id: 'viewer_guest' }), 'guest');
  assert.ok(!canReadPortalDocuments({ ...mkUser('viewer'), id: 'viewer_guest' }));
  assert.ok(!canReadPortalDocuments(mkUser('client')));
  assert.ok(!canReadPortalDocuments(mkUser('stakeholder')));
  assert.ok(canReadPortalDocuments(mkUser('owner')));
  assert.ok(canReadPortalDocuments(mkUser('executive')));
  assert.ok(canReadPortalDocuments(mkUser('engineer')));
  assert.ok(!canReadPortalDocuments({ ...mkUser('owner'), status: 'pending' as any }));
});

test('firestore.rules public portal kinds match the app and internal collections stay private', () => {
  const rules = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
  const m = rules.match(/match \/portal\/\{id\} \{\s*allow read: if resource\.data\.kind in \[([^\]]+)\]/);
  assert.ok(m, 'portal read rule found');
  const kinds = m![1].split(',').map((x) => x.trim().replace(/'/g, ''));
  assert.deepEqual([...kinds].sort(), [...PUBLIC_PORTAL_KINDS].sort());
  for (const col of ['procurement', 'documents', 'publications', 'events', 'reports', 'issues']) {
    const block = rules.slice(rules.indexOf(`match /${col}/`));
    const read = block.match(/allow read[^;]*;/)![0];
    assert.ok(!/if true/.test(read), `${col} must not be public`);
  }
});

// ---------------- 2.0: categories, construction journey, forecast, client snapshot ----------------
import { categoryProgress, classifyCategory, CONSTRUCTION_CATEGORIES } from './categories.ts';
import { computeJourney, defaultJourney, assignStages, currentStageIndex, isNineStageLayout, upgradeToTwelveStages, sheetTile } from './journey.ts';
import { forecastCompletion } from './metrics.ts';
import { clientStatus } from './portal.ts';

test('categories: every construction scope is classified and weighted category progress adds up to Actual Progress', () => {
  const r = buildRegister(input, TODAY);
  const m = computeMetrics(r, INITIAL_MILESTONES, TODAY);
  const scopes = r.filter((x) => x.kind === 'scope');
  assert.ok(scopes.every((s) => (CONSTRUCTION_CATEGORIES as readonly string[]).includes(s.category)));
  const total = scopes.reduce((a, s) => a + s.weight, 0);
  const cats = categoryProgress(r, TODAY);
  const sum = cats.reduce((a, c) => {
    const w = scopes.filter((s) => s.category === c.name).reduce((x, s) => x + s.weight, 0);
    return a + (c.actual ?? 0) * w;
  }, 0) / total;
  assert.ok(Math.abs(sum - m.actualPct) < 0.15, `categories ${sum} vs overall ${m.actualPct}`);
  assert.equal(classifyCategory({ name: 'Electrical rough-ins', kind: 'scope', phase: 'Finishing', stream: 'Construction' } as any), 'Electrical Works');
  assert.equal(classifyCategory({ name: 'Punchlist / rectification', kind: 'scope', phase: 'Finishing', stream: 'Construction' } as any), 'Punch Listing');
});

test('category override from the activity editor replaces the derived category', () => {
  const sc = INITIAL_SCOPES[0];
  const reg = buildRegister({ ...input, overrides: { ...INITIAL_OVERRIDES, [`sc|${sc.id}`]: { key: `sc|${sc.id}`, category: 'Turnover' } } }, TODAY);
  const a = reg.find((x) => x.sourceId === sc.id)!;
  assert.equal(a.category, 'Turnover');
  assert.equal(a.categorySet, true);
});

test('journey: stage progress comes from linked activities, nothing is double counted, explicit links win', () => {
  const r = buildRegister(input, TODAY);
  const cfg = defaultJourney();
  const links = assignStages(cfg, r);
  const all = [...links.values()].flat().map((x) => x.id);
  assert.equal(all.length, new Set(all).size, 'each activity in at most one stage');
  const stages = computeJourney(cfg, r, TODAY);
  assert.equal(stages.length, 12);
  assert.ok(stages.every((s) => s.progress === null || (s.progress >= 0 && s.progress <= 100)));
  // A stage without links reports "pending" (null), never an invented figure
  const empty = stages.find((s) => !s.linked);
  if (empty) assert.equal(empty.progress, null);
  // Explicit links override automatic ones and are removed from the automatic pool
  const pick = r.find((x) => x.kind === 'scope')!;
  cfg.stages[10].activityIds = [pick.id];
  const after = assignStages(cfg, r);
  assert.deepEqual(after.get(cfg.stages[10].id)!.map((x) => x.id), [pick.id]);
  assert.ok(![...after.entries()].some(([id, list]) => id !== cfg.stages[10].id && list.some((x) => x.id === pick.id)));
  assert.equal(currentStageIndex([{ status: 'Completed' }, { status: 'In Progress' }, { status: 'Upcoming' }]), 1);
});

test('journey: twelve stages for the three-storey house map real activities to the right stage', () => {
  const r = buildRegister(input, TODAY);
  const cfg = defaultJourney();
  const links = assignStages(cfg, r);
  const stageOf = (pred: (x: (typeof r)[number]) => boolean) => {
    const a = r.find(pred)!;
    return cfg.stages.find((s) => links.get(s.id)!.some((x) => x.id === a.id))?.name;
  };
  assert.equal(stageOf((x) => x.name === 'Site clearing & preparation'), 'Site Preparation');
  assert.equal(stageOf((x) => x.name === 'Footing concrete works'), 'Foundation Works');
  assert.equal(stageOf((x) => x.floor === 'GF' && x.name === 'Plumbing embedded works (parallel)'), 'Ground Floor Structure');
  assert.equal(stageOf((x) => x.floor === '2F' && x.name === 'I-beam connections'), 'Second Floor Structure');
  assert.equal(stageOf((x) => x.kind === 'pour' && x.floor === '2F'), 'Second Floor Structure');
  assert.equal(stageOf((x) => x.floor === '3F' && x.name === 'Steel deck / reinforcement'), 'Third Floor Structure');
  assert.equal(stageOf((x) => x.name === 'Roof trusses'), 'Roof Framing');
  assert.equal(stageOf((x) => x.floor === '2F' && x.name === 'Wall assembly works'), 'Walls and Partitions');
  assert.equal(stageOf((x) => x.floor === '3F' && x.name === 'Electrical works'), 'Plumbing, Electrical and Mechanical Works');
  assert.equal(stageOf((x) => x.floor === 'GF' && x.name === 'Doors & window hardware'), 'Ceilings, Doors and Windows');
  assert.equal(stageOf((x) => x.floor === '2F' && x.name === 'Tiling & floor finishes'), 'Interior Finishes');
  assert.equal(stageOf((x) => x.floor === '2F' && x.name === 'Final MEP / fixtures'), 'Testing, Final Inspection and Turnover');
  assert.equal(stageOf((x) => x.floor === '3F' && x.name === 'Final punchlist / rectification'), 'Testing, Final Inspection and Turnover');
  // Every construction scope lands in exactly one stage
  const all = [...links.values()].flat().map((x) => x.id);
  assert.equal(all.length, new Set(all).size);
  assert.ok(r.filter((x) => x.kind === 'scope').every((x) => all.includes(x.id)), 'no scope left out of the journey');
});

test('journey: the nine-stage layout upgrades to twelve stages keeping remarks, visibility, links and the sheet', () => {
  const nine = {
    id: 'journey' as const,
    sheetUrl: '/api/drive/file/Fsheet',
    sheetCols: 3,
    sheetRows: 3,
    stages: ['site', 'foundation', 'ground', 'framing', 'walls', 'roofFraming', 'roofing', 'enclosure', 'finishing'].map((rule, i) => ({
      id: `st-0${i + 1}`,
      order: i + 1,
      rule,
      name: `Old ${rule}`,
      description: '',
      visible: rule !== 'roofing',
      clientRemark: rule === 'site' ? 'Lot cleared' : undefined,
      activityIds: rule === 'walls' ? ['SC-x'] : undefined,
    })),
  };
  assert.ok(isNineStageLayout(nine));
  assert.ok(!isNineStageLayout(defaultJourney()));
  const up = upgradeToTwelveStages(nine);
  assert.equal(up.stages.length, 12);
  assert.equal(up.sheetUrl, '/api/drive/file/Fsheet');
  assert.equal(up.stages[0].clientRemark, 'Lot cleared');
  assert.equal(up.stages.find((s) => s.rule === 'roofing')!.visible, false);
  assert.deepEqual(up.stages.find((s) => s.rule === 'walls')!.activityIds, ['SC-x']);
  assert.equal(up.stages[3].name, 'Second Floor Structure');
});

test('journey: a nine-picture sheet is reused for twelve stages; a twelve-picture sheet is used in order', () => {
  const st = defaultJourney().stages.map((s, index) => ({ index, sheetIndex: s.sheetIndex }));
  assert.deepEqual(st.map((s) => sheetTile(s, 12, 3, 3)), [0, 1, 2, 3, 3, 4, 4, 5, 6, 7, 8, 8]);
  assert.deepEqual(st.map((s) => sheetTile(s, 12, 4, 3)), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.equal(sheetTile({ index: 5 }, 9, 3, 3), 5);
});

test('forecast: one authoritative forecast date shared by the client snapshot and the dashboards', () => {
  const r = buildRegister(input, TODAY);
  const m = computeMetrics(r, INITIAL_MILESTONES, TODAY);
  const snap = buildPortalSnapshot(r, INITIAL_MILESTONES, m, TODAY);
  assert.equal(snap.forecastCompletion, forecastCompletion(m));
  assert.equal(forecastCompletion(m), m.projectedCompletion);
  assert.equal(snap.actualPct, m.actualPct);
  assert.equal(snap.status, m.health);
});

test('client snapshot: categories, activities and journey stay client-safe and use the client status vocabulary', () => {
  const r = buildRegister(input, TODAY);
  const m = computeMetrics(r, INITIAL_MILESTONES, TODAY);
  const snap = buildPortalSnapshot(r, INITIAL_MILESTONES, m, TODAY, { profile: { id: 'profile', clientName: 'Sample Client', location: 'Sample City' } });
  const allowed = ['Upcoming', 'In Progress', 'Completed', 'Schedule Update Required'];
  assert.ok(snap.activities!.every((a) => allowed.includes(a.status)));
  assert.ok(snap.categories!.every((c) => allowed.includes(c.status)));
  assert.ok(snap.journey!.stages.every((s) => allowed.includes(s.status)));
  const json = JSON.stringify(snap);
  const owners = [...new Set(r.map((x) => x.owner).filter(Boolean))];
  owners.forEach((o) => assert.ok(!json.includes(o), `owner "${o}" must not reach the client`));
  assert.equal(snap.profile?.clientName, 'Sample Client');
  assert.equal(clientStatus('Delayed'), 'Schedule Update Required');
  assert.equal(clientStatus('Ongoing'), 'In Progress');
});

test('roles 2.0: Project Director manages, Construction Manager and Quality edit operations', () => {
  assert.equal(landingModule('director'), 'command');
  assert.equal(landingModule('construction_manager'), 'calendar');
  assert.ok(canOpenModule('director', 'publishing') && canOpenModule('director', 'journey'));
  assert.ok(canOpenModule('construction_manager', 'schedule') && !canOpenModule('construction_manager', 'publishing'));
  assert.ok(canOpenModule('quality', 'issues') && !canOpenModule('quality', 'journey'));
  assert.ok(canReadPortalDocuments(mkUser('director')));
});

// ---------------- Mobile site reporting ----------------
import { siteReportId, validateSiteReport, progressEditable } from './siteReport.ts';

test('site report: one deterministic ID per person, date and activity (no duplicates on retry)', () => {
  const a = siteReportId('2026-11-15', 'SC-sc_gf_s_3', 'uid123');
  assert.equal(a, siteReportId('2026-11-15', 'SC-sc_gf_s_3', 'uid123'));
  assert.notEqual(a, siteReportId('2026-11-16', 'SC-sc_gf_s_3', 'uid123'));
  assert.notEqual(a, siteReportId('2026-11-15', 'SC-sc_gf_s_3', 'otherUid'));
  assert.match(a, /^[a-zA-Z0-9_-]+$/);
  assert.ok(a.length <= 128);
});

test('site report validation: required activity, valid %, no future dates, explanation when progress goes down', () => {
  const r = buildRegister(input, TODAY);
  const sc = r.find((x) => x.kind === 'scope' && x.progress > 0 && x.progress < 100)!;
  const base = { date: TODAY, activityId: sc.id, progress: sc.progress, remarks: '', manpower: [], deliveries: [] };
  assert.ok(validateSiteReport({ ...base, activityId: '' }, undefined, TODAY).some((e) => /activity/i.test(e)));
  assert.ok(validateSiteReport({ ...base, progress: 120 }, sc, TODAY).some((e) => /between 0% and 100%/.test(e)));
  assert.ok(validateSiteReport({ ...base, date: '2099-01-01' }, sc, TODAY).some((e) => /future/.test(e)));
  assert.ok(validateSiteReport({ ...base, progress: 0 }, sc, TODAY).some((e) => /explain/.test(e)));
  assert.deepEqual(validateSiteReport({ ...base, progress: Math.min(100, sc.progress + 5) }, sc, TODAY), []);
  assert.ok(validateSiteReport({ ...base, manpower: [{ trade: '', headcount: 3 }], remarks: 'x' }, sc, TODAY).some((e) => /trade/.test(e)));
  assert.ok(progressEditable(sc));
  assert.ok(!progressEditable(r.find((x) => x.kind === 'pour')!));
});

// ---------------- Daily Construction Report ----------------
import { blankDailyReport, newDailyReportId, validateDailyReport, canEditReport, canReview, reviewActions, manpowerTotal } from './dailyReport.ts';

test('daily report: IDs are valid document IDs and references are readable', () => {
  const a = newDailyReportId('2026-11-15');
  const b = newDailyReportId('2026-11-15');
  assert.match(a.id, /^DR-20261115-[A-Za-z0-9]{6}$/);
  assert.match(a.reference, /^DCR-20261115-[A-Za-z0-9]{4}$/);
  assert.notEqual(a.id, b.id);
});

test('daily report validation: content, activity, manpower, materials, equipment, dates and failed photos', () => {
  const u = { id: 'u1', name: 'Site Engineer' };
  const r = blankDailyReport(TODAY, u);
  assert.ok(validateDailyReport(r, TODAY).some((e) => /Work Accomplished Today/.test(e)));
  const act = { activityId: 'SC-1', category: 'Structural', name: 'Columns', workDescription: 'Formworks', accomplishment: '', progress: 40, workStatus: 'In progress' as const, remarks: '' };
  const ok = { ...r, activities: [act] };
  assert.deepEqual(validateDailyReport(ok, TODAY), []);
  assert.ok(validateDailyReport({ ...ok, date: '2099-01-01' }, TODAY).some((e) => /future/.test(e)));
  // a work item does not have to be linked to a tracker activity
  assert.deepEqual(validateDailyReport({ ...ok, activities: [{ ...act, activityId: '' }] }, TODAY), []);
  assert.ok(validateDailyReport({ ...ok, activities: [{ ...act, workDescription: '', name: '' }] }, TODAY).some((e) => /describe the work/.test(e)));
  assert.ok(validateDailyReport({ ...ok, manpowerRoles: [{ role: 'Workers', count: -2 }] }, TODAY).some((e) => /whole numbers/.test(e)));
  assert.ok(validateDailyReport({ ...ok, manpowerRoles: [{ role: ' ', count: 3 }] }, TODAY).some((e) => /role/.test(e)));
  assert.ok(validateDailyReport({ ...ok, activities: [{ ...act, progress: 140 }] }, TODAY).some((e) => /between 0% and 100%/.test(e)));
  assert.ok(validateDailyReport({ ...ok, manpower: { ...ok.manpower, skilled: -1 } }, TODAY).some((e) => /whole numbers/.test(e)));
  assert.ok(validateDailyReport({ ...ok, manpower: { ...ok.manpower, general: 2.5 } }, TODAY).some((e) => /whole numbers/.test(e)));
  assert.ok(validateDailyReport({ ...ok, materials: [{ description: '', quantity: '', unit: '', deliveryDate: '', supplier: '', remarks: '' }] }, TODAY).some((e) => /material description/.test(e)));
  assert.ok(validateDailyReport({ ...ok, equipment: [{ description: '', quantity: '1', status: 'Operational', remarks: '' }] }, TODAY).some((e) => /equipment description/.test(e)));
  const photo = { fileId: 'Fabc', fileName: 'a.jpg', photoType: 'Activity photo', description: '', uploadStatus: 'failed' as const };
  assert.ok(validateDailyReport({ ...ok, photos: [photo] }, TODAY).some((e) => /failed to upload/.test(e)));
  assert.deepEqual(validateDailyReport({ ...ok, photos: [{ ...photo, uploadStatus: 'uploaded' }] }, TODAY), []);
  // an observation alone is a valid report
  assert.deepEqual(validateDailyReport({ ...r, site: { ...r.site, observations: 'Rain stopped work at 2 PM' } }, TODAY), []);
  assert.equal(manpowerTotal({ manpower: { skilled: 4, general: 6, subcontractor: 3, other: 1 } }), 14);
});

test('daily report workflow: submission never approves; only reviewers approve; preparer edits until review', () => {
  const r = blankDailyReport(TODAY, { id: 'u1', name: 'Engineer' });
  assert.ok(canEditReport(r, { id: 'u1', role: 'engineer' }));
  assert.ok(!canEditReport(r, { id: 'u2', role: 'engineer' }));
  assert.ok(!canEditReport(r, { id: 'u1', role: 'viewer' }));
  assert.ok(canEditReport({ ...r, status: 'returned' }, { id: 'u1', role: 'engineer' }));
  assert.ok(!canEditReport({ ...r, status: 'under_review' }, { id: 'u1', role: 'engineer' }));
  assert.ok(!canEditReport({ ...r, status: 'approved' }, { id: 'u1', role: 'engineer' }));
  assert.ok(canReview('manager') && canReview('director') && canReview('admin'));
  assert.ok(!canReview('engineer') && !canReview('staff') && !canReview('client'));
  assert.deepEqual(reviewActions('draft'), []);
  assert.deepEqual(reviewActions('pending'), []);
  assert.deepEqual(reviewActions('approved'), []);
  assert.deepEqual(reviewActions('submitted').map((a) => a.to), ['under_review', 'approved', 'returned']);
  assert.ok(reviewActions('under_review').find((a) => a.to === 'returned')!.needsRemarks);
});

test('monthly report: completed episodes, episodes rescheduled out of the month, narrative weekly reports', () => {
  const day = '2026-12-04';
  const eps = INITIAL_EPISODES.map((e) =>
    e.number <= 5
      ? { ...e, status: 'Completed' as const }
      : e.number >= 6 && e.number <= 8
      ? { ...e, status: 'Rescheduled' as const, shootStart: '2026-12-14', shootEnd: '2026-12-16' }
      : e
  );
  // the original (baseline) November dates are preserved when an episode is rescheduled
  const ov: Record<string, any> = { ...INITIAL_OVERRIDES };
  INITIAL_EPISODES.filter((e) => e.number >= 6 && e.number <= 8).forEach((e) => {
    const k = `e|${e.id}|s`;
    ov[k] = { ...(ov[k] || {}), key: k, baselineStart: e.shootStart, baselineFinish: e.shootEnd, revisionCount: 1 };
  });
  const reg = buildRegister({ ...input, episodes: eps, overrides: ov }, day);
  const nar = [
    { reference: 'WAR-2026-11-16', type: 'weekly', status: 'approved', periodStart: '2026-11-16', updatedAt: '2026-11-23T00:00:00Z', figures: { actualPct: 6.1 }, sections: [{ key: 'summary', text: 'Week 3 summary.' }] },
    { reference: 'WAR-2026-11-23-old', type: 'weekly', status: 'draft', periodStart: '2026-11-23', updatedAt: '2026-11-29T00:00:00Z', figures: { actualPct: 6.3 }, sections: [] },
    { reference: 'WAR-2026-11-23', type: 'weekly', status: 'review', periodStart: '2026-11-23', updatedAt: '2026-11-30T00:00:00Z', figures: { actualPct: 6.4 }, sections: [{ key: 'summary', text: 'Week 4 summary.' }] },
  ];
  const tracker = [{ id: 'W-2026-11-09', type: 'weekly', status: 'published', narrative: { executiveSummary: 'Tracker week.' } } as any];
  const m = buildMonthlyContent(reg, INITIAL_MILESTONES, [], [], tracker, '2026-11-01', day, nar);

  const p = m.production;
  assert.equal(p.windows, 5, 'Ep 1-5 shoot in November');
  assert.equal(p.completed, 5);
  assert.equal(p.rescheduled, 3, 'Ep 6-8 were planned in November and moved');
  const moved = p.shoots.filter((r) => /^Rescheduled to/.test(r.note));
  assert.equal(moved.length, 3);
  assert.ok(moved.every((r) => r.note.includes('December 14') && /originally November/.test(r.note)), moved.map((r) => r.note).join(' | '));
  assert.ok(p.shoots.filter((r) => r.status === 'Completed').length === 5);
  assert.match(m.autoSummary, /3 episode shoots rescheduled out of the month/);

  const wk = (s: string) => m.weekly.find((w) => w.id === `W-${s}`)!;
  assert.equal(wk('2026-11-09').status, 'published', 'tracker weekly report wins');
  assert.equal(wk('2026-11-16').status, 'approved · WAR-2026-11-16');
  assert.equal(wk('2026-11-16').actual, 6.1);
  assert.equal(wk('2026-11-16').summary, 'Week 3 summary.');
  assert.equal(wk('2026-11-23').status, 'for review · WAR-2026-11-23', 'most advanced status first');
  assert.equal(wk('2026-11-30').status, 'not generated');
});

// ---------------- Navigation cleanup: merged sections keep their old addresses ----------------
import { resolveRoute } from './routes.ts';

const NAV = ['command', 'notifications', 'tracker', 'timeline', 'calendar', 'site', 'procurement', 'prodcal', 'palign', 'edu', 'analytics', 'issues', 'narrative', 'documents', 'overview', 'publishing', 'journey', 'roles', 'settings'];

test('old addresses of merged sections open the section that now holds the feature', () => {
  const r = (h: string) => resolveRoute(h, NAV);
  assert.deepEqual(r('#/executive'), { section: 'command', tab: 'executive', param: undefined });
  assert.deepEqual(r('#/executive/health'), { section: 'command', tab: 'health', param: undefined });
  assert.deepEqual(r('#/executive/forecast'), { section: 'calendar', tab: 'agenda', param: undefined });
  assert.deepEqual(r('#/construction'), { section: 'calendar', tab: 'month', param: undefined });
  assert.deepEqual(r('#/construction/manpower'), { section: 'calendar', tab: 'manpower', param: undefined });
  assert.deepEqual(r('#/construction/gf'), { section: 'overview', tab: 'deck', param: 'gf' });
  assert.deepEqual(r('#/construction/pours'), { section: 'overview', tab: 'deck', param: 'pours' });
  assert.deepEqual(r('#/tracker/board'), { section: 'overview', tab: 'deck', param: 'upcoming' });
  assert.deepEqual(r('#/timeline/master'), { section: 'overview', tab: 'deck', param: 'master' });
  assert.deepEqual(r('#/production'), { section: 'prodcal', tab: 'calendar', param: undefined });
  assert.deepEqual(r('#/production/calendar'), { section: 'overview', tab: 'deck', param: 'production' });
  assert.deepEqual(r('#/production/episodes'), { section: 'palign', tab: 'episodes', param: undefined });
  assert.deepEqual(r('#/production/alignment'), { section: 'palign', tab: 'shoots', param: undefined });
  assert.deepEqual(r('#/milestones'), { section: 'tracker', tab: 'milestones', param: undefined });
  assert.deepEqual(r('#/schedule/forecast'), { section: 'analytics', tab: 'forecast', param: undefined });
  assert.deepEqual(r('#/schedule/alignment'), { section: 'palign', tab: 'shoots', param: undefined });
  assert.deepEqual(r('#/analytics/forecast'), { section: 'analytics', tab: 'forecast', param: undefined });
  assert.deepEqual(r('#/sync'), { section: 'settings', tab: 'sync', param: undefined });
  // One report system: the former Weekly & Monthly Reports and Project Records Archive
  assert.deepEqual(r('#/reports'), { section: 'narrative', tab: 'generate', param: undefined });
  assert.deepEqual(r('#/reports/monthly'), { section: 'narrative', tab: 'generate', param: undefined });
  assert.deepEqual(r('#/reports/summary'), { section: 'narrative', tab: 'summary', param: undefined });
  assert.deepEqual(r('#/archive'), { section: 'narrative', tab: 'archive', param: undefined });
  assert.deepEqual(r('#/reports/monthly/id=M-2026-11'), { section: 'narrative', tab: 'archive', param: 'legacy=M-2026-11' });
  assert.deepEqual(r('#/reports/weekly/id=W-2026-11-16'), { section: 'narrative', tab: 'archive', param: 'legacy=W-2026-11-16' });
  // Current addresses are unchanged, parameters kept
  assert.deepEqual(r('#/tracker/register/status=Ongoing'), { section: 'tracker', tab: 'register', param: 'status=Ongoing' });
  assert.deepEqual(r('#/calendar/day/2026-11-30'), { section: 'calendar', tab: 'day', param: '2026-11-30' });
  assert.deepEqual(r('#/narrative/archive/NR-1'), { section: 'narrative', tab: 'archive', param: 'NR-1' });
  // Unknown → Dashboard
  assert.deepEqual(r('#/finance/x'), { section: 'command' });
  assert.deepEqual(r(''), { section: 'command' });
});

test('every redirect target and the landing page of each role is a current section', () => {
  for (const h of ['executive', 'construction', 'production', 'milestones', 'schedule', 'sync', 'construction/3f', 'executive/team', 'reports', 'reports/weekly', 'archive']) assert.ok(NAV.includes(resolveRoute(h, NAV).section), h);
  for (const role of ['admin', 'director', 'manager', 'construction_manager', 'engineer', 'quality', 'production', 'staff', 'viewer'] as const) {
    const home = landingModule(role);
    assert.ok(NAV.includes(home), `${role} lands on ${home}`);
    assert.ok(canOpenModule(role, home), `${role} can open ${home}`);
  }
});

test('the project calendar carries manpower plans and the workstream/status of tracker activities', () => {
  const reg = buildRegister(input, TODAY);
  const items = buildCalendar({
    register: reg,
    manpower: [
      { id: 'm1', trade: 'Masons', team: 'Crew A', headcount: 6, start: '2026-06-03', end: '2026-06-10', createdAt: '', createdBy: '', updatedAt: '' } as any,
      { id: 'm2', trade: 'Old', start: '2026-06-03', end: '2026-06-04', archived: true, createdAt: '', createdBy: '', updatedAt: '' } as any,
    ],
    today: '2026-06-05',
  });
  const mp = items.filter((i) => i.type === 'Manpower');
  assert.equal(mp.length, 1, 'archived plans are left out');
  assert.equal(mp[0].title, 'Manpower: Masons (6)');
  assert.equal(mp[0].route, 'calendar/manpower');
  assert.match(mp[0].sub, /Crew A/);
  const act = items.find((i) => i.activityId && i.type !== 'Manpower');
  assert.ok(act?.workstream && act.status, 'register items carry workstream and status for the filters');
});

// ---------------- One report system: weekly / monthly reports carry the data tables ----------------
import { asProjectReport, galleryPhotosOf, hasDataTables, photosToWithdraw, portalReportId, reportNarrativeOf, reviseReport, titleWithPeriod } from './reportRecords.ts';

const nr = (over: Record<string, unknown> = {}) =>
  ({
    id: 'NR-M-2026-11',
    type: 'monthly',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    title: 'Monthly Narrative Report — November 2026',
    status: 'approved',
    sections: [
      { key: 'summary', title: 'Summary', text: 'Episodes 1-5 completed.' },
      { key: 'accomplishments', title: 'Accomplishments', text: 'Ground floor slab poured.' },
      { key: 'nextPlan', title: 'Next', text: 'Second floor columns.' },
    ],
    figures: { a: 1 },
    data: { frozenAt: '2026-12-01' },
    approvedBy: 'PM',
    approvedAt: '2026-12-01T00:00:00Z',
    publishedAt: '2026-12-02T00:00:00Z',
    publishedBy: 'PM',
    reviewedBy: 'PM',
    revisions: [],
    createdAt: '2026-12-01T00:00:00Z',
    preparedBy: 'Staff',
    updatedAt: '2026-12-02T00:00:00Z',
    updatedBy: 'PM',
    ...over,
  }) as any;

test('weekly and monthly reports publish to the same portal record as the earlier format', () => {
  assert.equal(portalReportId(nr()), 'M-2026-11');
  assert.equal(portalReportId(nr({ type: 'weekly', periodStart: '2026-11-16' })), 'W-2026-11-16');
  assert.ok(hasDataTables(nr()) && hasDataTables(nr({ type: 'weekly' })));
  assert.ok(!hasDataTables(nr({ type: 'daily' })));
  const p = asProjectReport(nr());
  assert.equal(p.id, 'M-2026-11');
  assert.equal(p.status, 'published');
  assert.deepEqual(p.frozen, { frozenAt: '2026-12-01' });
  assert.equal(reportNarrativeOf(nr()).executiveSummary, 'Episodes 1-5 completed.');
  assert.equal(reportNarrativeOf(nr()).construction, 'Ground floor slab poured.');
  assert.equal(asProjectReport(nr({ publishedAt: undefined })).status, 'approved');
  // the portal / export title names the period once
  assert.equal(titleWithPeriod(nr({ title: 'Monthly Construction Progress Report' })), 'Monthly Construction Progress Report — November 2026');
  assert.equal(titleWithPeriod(nr()), 'Monthly Narrative Report — November 2026');
  assert.match(titleWithPeriod(nr({ type: 'weekly', title: 'Weekly Accomplishment Report', periodStart: '2026-11-16', periodEnd: '2026-11-22' })), /^Weekly Accomplishment Report — Nov/);
});

test('revising an approved report keeps the approved version and reopens a draft without its approval', () => {
  const r = reviseReport(nr(), 'PM', ' Episode 6 date corrected ', '2026-12-05T00:00:00Z');
  assert.equal(r.status, 'draft');
  assert.equal(r.versions!.length, 1);
  const v = r.versions![0];
  assert.equal(v.version, 1);
  assert.equal(v.reason, 'Episode 6 date corrected');
  assert.deepEqual(v.data, { frozenAt: '2026-12-01' });
  assert.equal(v.approvedBy, 'PM');
  assert.equal(v.publishedAt, '2026-12-02T00:00:00Z');
  for (const k of ['data', 'approvedBy', 'approvedAt', 'publishedAt', 'publishedBy', 'reviewedBy']) assert.ok(!(k in r), k);
  assert.deepEqual(r.sections, nr().sections, 'text is kept for editing');
  assert.equal(r.revisions.length, 1);
  assert.throws(() => reviseReport(nr({ status: 'draft' }), 'PM', 'x', 'now'));
  assert.throws(() => reviseReport(nr(), 'PM', '   ', 'now'));
  const again = reviseReport({ ...r, status: 'approved', data: { frozenAt: '2026-12-06' } }, 'PM', 'second', 'later');
  assert.equal(again.versions!.length, 2);
  assert.equal(again.versions![1].version, 2);
});

test('a weekly report publishes the photos it includes to the Progress Gallery; withdrawn only when nothing else shows them', () => {
  const ph = (fileId: string, include = true) => ({ fileId, url: `/api/drive/file/${fileId}`, caption: `Slab ${fileId}`, date: '2026-11-18', activity: 'GF slab', source: 'DCR-1', include });
  const w = nr({ type: 'weekly', periodStart: '2026-11-16', periodEnd: '2026-11-22', photos: [ph('a'), ph('b', false), ph('c')] });
  assert.deepEqual(galleryPhotosOf(w).map((p) => p.fileId), ['a', 'c'], 'only included photos');
  assert.equal(galleryPhotosOf(w)[0].caption, 'Slab a');
  assert.ok(!('source' in galleryPhotosOf(w)[0]) && !('include' in galleryPhotosOf(w)[0]), 'internal fields not published');
  assert.deepEqual(galleryPhotosOf(nr({ photos: [ph('a')] })), [], 'monthly reports publish no photos');
  const other = nr({ type: 'weekly', photos: [ph('c')] });
  assert.deepEqual(photosToWithdraw(['a', 'c', 'd', 'a'], { publishedReports: [other], publishedPhotoFileIds: ['d'] }), ['a']);
});
