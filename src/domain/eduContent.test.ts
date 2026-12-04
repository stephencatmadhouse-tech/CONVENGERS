/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_SCOPES, INITIAL_MILESTONES, INITIAL_CONCRETE_POURS, INITIAL_EPISODES, INITIAL_OVERRIDES, INITIAL_CHARACTERS } from '../db/seedData.ts';
import { buildRegister } from './register.ts';
import { buildProduction } from './productionAlignment.ts';
import { buildEdu, eduAlerts, eduKpis, eduWorkbook, eduData, validUrl } from './eduContent.ts';
import { EDU_SEED } from './eduSeed.ts';
import type { EpisodeProduction } from '../types/index.ts';

const base = { scopes: INITIAL_SCOPES, milestones: INITIAL_MILESTONES, pours: INITIAL_CONCRETE_POURS, episodes: INITIAL_EPISODES, activities: [], overrides: INITIAL_OVERRIDES, characters: INITIAL_CHARACTERS };
const ep = (n: number) => INITIAL_EPISODES.find((e) => e.number === n && !e.episodeLabel)!;
function run(records: EpisodeProduction[] = [], today = '2026-12-01') {
  const register = buildRegister(base, today);
  const p = buildProduction({ episodes: INITIAL_EPISODES, characters: INITIAL_CHARACTERS, register, records, overrides: INITIAL_OVERRIDES, today });
  return { p, list: buildEdu(p, records), today };
}

test('educational content: all 24 episodes preloaded from the meeting notes on the existing episode records', () => {
  const { list } = run();
  assert.equal(list.length, 24);
  assert.deepEqual(list.map((e) => e.number), Array.from({ length: 24 }, (_, i) => i + 1));
  list.forEach((e) => {
    assert.equal(e.id, ep(e.number).id, 'linked to the existing episode record (no duplicate)');
    assert.equal(e.filmTitle, ep(e.number).title, 'film title kept');
    assert.equal(e.title, EDU_SEED[e.number].title);
    assert.deepEqual(e.points, EDU_SEED[e.number].points, 'notes kept as written');
  });
  assert.equal(list[0].format, 'standalone');
  assert.equal(list[23].format, 'standalone');
  assert.ok(list.slice(1, 23).every((e) => e.format === 'standard'));
  assert.equal(list[1].topicStatus, 'Pending');
  assert.equal(list[9].topicStatus, 'Pending');
  assert.deepEqual(list[5].references, ['https://www.facebook.com/share/r/1Ka5uiToEp/', 'https://www.facebook.com/share/r/1EBav5aysc/']);
  assert.equal(list.filter((e) => e.topicStatus === 'Confirmed').length, 0, 'no topic is confirmed automatically');
});

test('educational content: time-sensitive suggestions and construction dependencies (reference only)', () => {
  const { list } = run();
  const ts = list.filter((e) => e.classification === 'time').map((e) => e.number);
  assert.deepEqual(ts, [3, 5, 6, 7, 13, 19, 20, 21, 22]);
  assert.ok(list.every((e) => e.classSuggested), 'suggestions until an administrator confirms');
  const e5 = list[4];
  assert.ok(e5.milestones.some((m) => /Excavation/.test(m.name)));
  assert.equal(e5.depStatus, 'Missed Shooting Window', 'excavation finished in October without recorded filming');
  const e13 = list[12];
  assert.equal(e13.depStatus, 'Construction Activity in Progress');
  const e6 = list[5];
  assert.equal(e6.depStatus, 'Shooting Coordination Required');
  assert.equal(e6.confirmed, undefined, 'never scheduled from construction dates');
  assert.equal(list[6].depStatus, 'Milestone Not Linked', 'toolbox meeting has no specific milestone');
  // last opportunity: within 3 days of the end of the activity
  const late = run([], '2027-01-07').list[12];
  assert.equal(late.depStatus, 'Last Opportunity to Shoot');
  // filmed → completed
  const filmed = run([{ id: ep(5).id, edu: { checklist: { eduFootage: true } } }]).list[4];
  assert.equal(filmed.depStatus, 'Construction Activity Completed');
  // administrator reclassifies
  const re = run([{ id: ep(9).id, classification: 'time' }]).list[8];
  assert.equal(re.classification, 'time');
  assert.equal(re.classSuggested, false);
});

test('educational content: readiness checklist, mandatory requirements and stored edits', () => {
  const { list } = run();
  assert.ok(list.every((e) => e.checklist.length === 17));
  assert.ok(list.every((e) => !e.readiness.ready), 'nothing is production-ready with incomplete requirements');
  const e = ep(8);
  const cast = Object.fromEntries(e.characters.map((c) => [c, { availability: 'Available' as const }]));
  const rec: EpisodeProduction = {
    id: e.id,
    directorConfirmed: true,
    cast,
    checklist: { script: true, siteAccess: true, camera: true },
    approval: { start: '2026-12-20', end: '2026-12-20', by: 'D', at: 'x' },
    eduApproval: { script: { by: 'D', at: 'x' } },
    edu: { topicStatus: 'Confirmed', objective: 'Explain time and labor cost', checklist: { techVerified: true }, clarifications: [{ id: 'c1', text: 'x', status: 'Answered', answer: 'y' }] },
  };
  const r = run([rec]).list[7];
  assert.ok(r.readiness.ready, r.readiness.missing.join(', '));
  assert.equal(r.status, 'Scheduled');
  assert.equal(r.light, 'green');
  // an open clarification blocks technical verification
  const blocked = run([{ ...rec, edu: { ...rec.edu, clarifications: [{ id: 'c1', text: 'x', status: 'Open' }] } }]).list[7];
  assert.equal(blocked.readiness.ready, false);
  assert.ok(blocked.readiness.missing.includes('Technical information verified'));
  // stored edits take precedence over the notes; clarifications kept
  const d = eduData(3, { title: 'Soil Testing', topicStatus: 'Confirmed' });
  assert.equal(d.data.title, 'Soil Testing');
  assert.equal(d.data.points!.length, EDU_SEED[3].points.length);
  assert.equal(d.data.clarifications!.length, EDU_SEED[3].clarifications.length);
});

test('educational content: KPIs, the six alert triggers, Excel export', () => {
  const { list, today } = run();
  const k = eduKpis(list, today);
  assert.equal(k.total, 24);
  assert.equal(k.timeSensitive, 9);
  assert.equal(k.confirmedTopics, 0);
  assert.ok(k.pendingClarification >= 20);
  const a = eduAlerts(list, today);
  for (const t of ['missed', 'coordination', 'technical']) assert.ok(a.some((x) => x.trigger === t), t);
  a.forEach((x) => assert.ok(x.episode && x.reason && x.action && x.responsible && x.priority));
  const late = run([], '2027-01-07');
  assert.ok(eduAlerts(late.list, late.today).some((x) => x.trigger === 'lastChance' && x.priority === 'CRITICAL'));
  const soon = run([], '2026-12-03');
  assert.ok(eduAlerts(soon.list, soon.today).some((x) => x.trigger === 'milestone'), 'upcoming construction milestone');
  const wb = eduWorkbook(list, today);
  assert.match(wb, /<Workbook/);
  for (const s of ['Summary', 'Episodes', 'Time-Sensitive', 'Upcoming Shoots', 'Clarifications', 'Characters', 'Alerts']) assert.ok(wb.includes(`ss:Name="${s}"`), s);
  assert.ok(validUrl('https://www.facebook.com/reel/1423018508769107'));
  assert.equal(validUrl('not a link'), false);
});

test('educational content: client library — visibility is manager-controlled, nothing shown by default, video only once published', async () => {
  const { redactForPublic } = await import('./productionAlignment.ts');
  const { libraryStatus } = await import('./eduContent.ts');
  const lib = { category: 'Construction Quality', summary: 'Why rebar spacing matters', thumbnail: 'https://example.com/t.jpg', video: 'https://example.com/v', publishedOn: '2026-11-20' };
  const recs: EpisodeProduction[] = [
    { id: ep(6).id, edu: { library: lib } },
    { id: ep(7).id, edu: { library: lib }, eduVisibility: 'stakeholder' },
    { id: ep(8).id, edu: { library: lib }, eduVisibility: 'published' },
  ];
  const { p, list } = run(recs);
  assert.ok(list.filter((e) => ![6, 7, 8].includes(e.number)).every((e) => e.visibility === 'internal'), 'internal by default');
  assert.equal(list[5].library.category, 'Construction Quality', 'internal app keeps the details');
  assert.equal(list[7].library.status, 'Published');
  assert.notEqual(list[6].library.status, 'Published', 'approved is not released');
  const pub = redactForPublic({ ...p, edu: list });
  const e6 = pub.edu!.find((e) => e.number === 6)!;
  const e7 = pub.edu!.find((e) => e.number === 7)!;
  const e8 = pub.edu!.find((e) => e.number === 8)!;
  assert.equal(e6.library.category, undefined, 'internal entries carry no library details');
  assert.equal(e6.library.video, undefined);
  assert.equal(e7.library.category, 'Construction Quality');
  assert.equal(e7.library.video, undefined, 'video link hidden until published');
  assert.equal(e8.library.video, 'https://example.com/v');
  assert.ok(pub.edu!.every((e) => !e.techPerson && !e.coordinator && !e.clarifications.length));
  // status: Published only through visibility; otherwise the team's status or production progress
  assert.deepEqual(libraryStatus('internal', undefined, 'Not Started', false), { status: 'Upcoming', auto: true });
  assert.deepEqual(libraryStatus('stakeholder', undefined, 'In Post-Production', false), { status: 'In Progress', auto: true });
  assert.deepEqual(libraryStatus('stakeholder', 'In Progress', 'Not Started', false), { status: 'In Progress', auto: false });
  assert.deepEqual(libraryStatus('stakeholder', 'Published' as any, 'Completed', true), { status: 'In Progress', auto: true }, 'a stored "Published" never publishes');
  assert.deepEqual(libraryStatus('published', undefined, 'Not Started', false), { status: 'Published', auto: false });
  // invalid links are dropped
  const bad = run([{ id: ep(6).id, edu: { library: { thumbnail: 'javascript:alert(1)', video: 'not a link' } }, eduVisibility: 'published' }]).list[5];
  assert.equal(bad.library.thumbnail, undefined);
  assert.equal(bad.library.video, undefined);
});
