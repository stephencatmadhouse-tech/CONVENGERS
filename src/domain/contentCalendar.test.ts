/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_SCOPES, INITIAL_MILESTONES, INITIAL_CONCRETE_POURS, INITIAL_EPISODES, INITIAL_OVERRIDES, INITIAL_CHARACTERS } from '../db/seedData.ts';
import { buildRegister } from './register.ts';
import { buildProduction } from './productionAlignment.ts';
import { productionCategoryOf } from './productionCalendar.ts';
import {
  calendarContent,
  calendarItems,
  opportunities,
  overview,
  conflicts,
  applyFilters,
  notices,
  mySchedule,
  planningMonths,
  toCCEvent,
  normalizeReminderDays,
} from './contentCalendar.ts';
import type { AvailabilityResponse, CalendarEvent, EpisodeProduction } from '../types/index.ts';

const TODAY = '2026-11-30';
const base = { scopes: INITIAL_SCOPES, milestones: INITIAL_MILESTONES, pours: INITIAL_CONCRETE_POURS, episodes: INITIAL_EPISODES, activities: [], overrides: INITIAL_OVERRIDES, characters: INITIAL_CHARACTERS };
const ev = (o: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'EV1', date: '2026-12-10', type: 'Other', title: 'Script reading', done: false, createdAt: '2026-11-29T00:00:00Z', createdBy: 'M', updatedAt: '2026-11-29T00:00:00Z', updatedBy: 'M',
  category: 'rehearsal', visibility: 'stakeholder', approval: 'approved', published: true, ...o,
});
function build(opts: { records?: EpisodeProduction[]; events?: CalendarEvent[]; responses?: AvailabilityResponse[]; today?: string; internal?: boolean } = {}) {
  const today = opts.today || TODAY;
  const register = buildRegister(base, today);
  const p = buildProduction({ episodes: INITIAL_EPISODES, characters: INITIAL_CHARACTERS, register, records: opts.records || [], responses: opts.responses, overrides: INITIAL_OVERRIDES, today });
  p.calendar = calendarContent({ events: opts.events || [], characters: INITIAL_CHARACTERS, responses: opts.responses, internal: opts.internal });
  return p;
}
const C1 = INITIAL_CHARACTERS[0];
const C2 = INITIAL_CHARACTERS[1];

test('content calendar: construction entries are never calendar items; production categories are', () => {
  assert.equal(productionCategoryOf({ category: 'construction', type: 'Other' }), null);
  assert.equal(productionCategoryOf({ category: 'milestone', type: 'Other' }), null);
  assert.equal(productionCategoryOf({ type: 'Inspection' }), null);
  assert.equal(productionCategoryOf({ type: 'Delivery' }), null);
  assert.equal(productionCategoryOf({ category: 'content', type: 'Other' }), 'shoot');
  assert.equal(productionCategoryOf({ category: 'photo', type: 'Other' }), 'shoot');
  assert.equal(productionCategoryOf({ type: 'Meeting' }), 'meeting');
  assert.equal(toCCEvent(ev({ category: 'construction', title: 'Electrical works' })), null);
  const p = build({ events: [ev({ id: 'X1', category: 'construction', title: 'Plumbing works' }), ev({ id: 'X2' })] });
  const items = calendarItems(p);
  assert.ok(items.length > 0);
  assert.ok(items.every((i) => ['shoot', 'talent', 'meeting', 'rehearsal', 'deadline', 'announcement'].includes(i.category)), 'only production categories');
  assert.ok(!items.some((i) => /plumbing works|electrical works|wall assembly|concrete/i.test(i.title)), 'no construction activity titles');
  // register construction activities are not items either
  const names = new Set(p.milestones.map((m) => m.name));
  assert.ok(!items.some((i) => names.has(i.title)));
});

test('content calendar: episode shoots come from the episode database; projected construction dates are not shoots', () => {
  const p = build();
  const items = calendarItems(p);
  const shoots = items.filter((i) => i.source === 'episode');
  const scheduled = INITIAL_EPISODES.filter((e) => e.shootStart).length;
  assert.equal(shoots.length, scheduled, 'one shoot per scheduled episode, no duplicates');
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
  shoots.forEach((s) => {
    const e = INITIAL_EPISODES.find((x) => x.id === s.episodeId)!;
    assert.equal(s.start, e.shootStart);
  });
  // an episode without its own date never appears on the calendar from a construction projection
  const noDate = { ...INITIAL_EPISODES.find((e) => e.number === 6)!, shootStart: '', shootEnd: '' };
  const register = buildRegister({ ...base, episodes: INITIAL_EPISODES.map((e) => (e.id === noDate.id ? noDate : e)) }, TODAY);
  const p2 = buildProduction({ episodes: INITIAL_EPISODES.map((e) => (e.id === noDate.id ? noDate : e)), characters: INITIAL_CHARACTERS, register, records: [], today: TODAY });
  p2.calendar = calendarContent({ events: [], characters: INITIAL_CHARACTERS });
  assert.ok(!calendarItems(p2).some((i) => i.source === 'episode' && i.episodeId === noDate.id));
  const opp = opportunities(p2).find((o) => o.episodeId === noDate.id)!;
  assert.equal(opp.status, 'NEW OPPORTUNITY');
  assert.ok(opp.window, 'a recommended window is offered');
  assert.equal(opp.scheduled, undefined, 'not scheduled automatically');
});

test('content calendar: construction-related production alerts (status, urgency, window)', () => {
  const p = build();
  const opps = opportunities(p);
  assert.ok(opps.length > 0);
  opps.forEach((o) => {
    assert.ok(['NEW OPPORTUNITY', 'FOR COORDINATION', 'AWAITING CONFIRMATION', 'READY FOR PRODUCTION', 'COMPLETED', 'MISSED OPPORTUNITY'].includes(o.status));
    assert.ok(['CRITICAL', 'HIGH', 'NORMAL'].includes(o.urgency));
    assert.ok(o.milestones.length > 0);
    const ep = p.episodes.find((e) => e.id === o.episodeId)!;
    assert.equal(ep.classification, 'time');
  });
  // a finished construction window without filming is a missed opportunity
  const late = build({ today: '2027-06-01' });
  assert.ok(opportunities(late).some((o) => o.status === 'MISSED OPPORTUNITY'));
});

test('content calendar: talent availability statuses and talent responses', () => {
  const e9 = INITIAL_EPISODES.find((e) => e.number === 9)!;
  const cid = e9.characters.find((id) => INITIAL_CHARACTERS.some((c) => c.id === id))!;
  const r: AvailabilityResponse = { id: `${cid}__${e9.id}`, characterId: cid, targetType: 'episode', targetId: e9.id, status: 'Available', by: 'Actor', byEmail: 'a@x', at: '2026-11-29T00:00:00Z' };
  let item = calendarItems(build({ responses: [r] })).find((i) => i.episodeId === e9.id && i.source === 'episode')!;
  assert.equal(item.people.find((x) => x.id === cid)!.status, 'AVAILABLE');
  const approved: EpisodeProduction = { id: e9.id, approval: { start: e9.shootStart, end: e9.shootEnd, by: 'D', at: '2026-11-29T00:00:00Z' } };
  item = calendarItems(build({ responses: [r], records: [approved] })).find((i) => i.episodeId === e9.id && i.source === 'episode')!;
  assert.equal(item.people.find((x) => x.id === cid)!.status, 'CONFIRMED FOR SHOOT');
  const un = { ...r, status: 'Unavailable' as const, at: '2026-11-30T00:00:00Z' };
  item = calendarItems(build({ responses: [un], records: [approved] })).find((i) => i.episodeId === e9.id && i.source === 'episode')!;
  assert.equal(item.people.find((x) => x.id === cid)!.status, 'UNAVAILABLE');
  assert.ok(item.pending);
  // a later production-team entry overrides an older talent answer
  const team: EpisodeProduction = { ...approved, cast: { [cid]: { availability: 'Available', at: '2026-12-01T00:00:00Z' } } };
  item = calendarItems(build({ responses: [un], records: [team] })).find((i) => i.episodeId === e9.id && i.source === 'episode')!;
  assert.equal(item.people.find((x) => x.id === cid)!.status, 'CONFIRMED FOR SHOOT');
  // blocked dates become a Talent Availability item
  const blocked: AvailabilityResponse = { id: `${cid}__U-1`, characterId: cid, targetType: 'dates', targetId: 'U-1', status: 'Unavailable', start: '2026-12-20', end: '2026-12-22', by: 'Actor', byEmail: 'a@x', at: '2026-11-29T00:00:00Z' };
  const t = calendarItems(build({ responses: [blocked] })).find((i) => i.source === 'unavailable')!;
  assert.equal(t.category, 'talent');
  assert.equal(t.start, '2026-12-20');
});

test('content calendar: conflicts, overview cards, filters, search, reminders and notices', () => {
  const evA = ev({ id: 'A', category: 'shoot', title: 'Special shoot', date: '2026-12-12', time: '09:00', endTime: '12:00', location: 'Makati studio', characters: [C1.id, C2.id], status: 'Confirmed' });
  const evB = ev({ id: 'B', category: 'rehearsal', title: 'Blocking', date: '2026-12-12', time: '10:00', endTime: '11:00', location: 'Quezon City', characters: [C1.id], status: 'Confirmed' });
  const evC = ev({ id: 'C', category: 'meeting', title: 'Creative direction', date: '2026-12-12', time: '13:00', endTime: '14:00', location: 'Quezon City', characters: [C1.id] });
  const resp: AvailabilityResponse[] = [
    { id: `${C1.id}__A`, characterId: C1.id, targetType: 'event', targetId: 'A', status: 'Available', by: 'x', byEmail: 'x', at: '2026-11-29T00:00:00Z' },
    { id: `${C1.id}__B`, characterId: C1.id, targetType: 'event', targetId: 'B', status: 'Available', by: 'x', byEmail: 'x', at: '2026-11-29T00:00:00Z' },
  ];
  const p = build({ events: [evA, evB, evC], responses: resp });
  const items = calendarItems(p);
  const cl = conflicts(items, TODAY);
  const ab = cl.find((c) => [c.a.ref, c.b.ref].sort().join() === 'A,B');
  assert.ok(ab, 'overlapping times at different places');
  assert.equal(ab!.confirmed, true, 'both confirmed for shoot');
  assert.ok(!cl.some((c) => [c.a.ref, c.b.ref].includes('C') && [c.a.ref, c.b.ref].includes('A')), 'no overlap in time → no conflict');

  const o = overview(items, opportunities(p), TODAY);
  assert.equal(applyFilters(items, { card: 'shoots' }, TODAY).length, o.shoots);
  assert.equal(applyFilters(items, { card: 'pending' }, TODAY).length, o.pending);
  assert.ok(o.episodes > 0 && o.episodes <= o.shoots);
  assert.ok(applyFilters(items, { character: C1.id }, TODAY).every((i) => i.people.some((x) => x.id === C1.id)));
  assert.ok(applyFilters(items, { q: 'blocking' }, TODAY).some((i) => i.ref === 'B'));
  assert.ok(applyFilters(items, { category: 'rehearsal' }, TODAY).every((i) => i.category === 'rehearsal'));

  assert.deepEqual(normalizeReminderDays(), [7, 3, 1, 0]);
  const rem = notices({ items, opps: [], reminderDays: [12], today: TODAY, team: true });
  assert.ok(rem.some((n) => n.kind === 'reminder' && n.title.startsWith('In 12 days')));
  assert.ok(rem.some((n) => n.kind === 'urgent'), 'conflict raised for the team');
  const mine = new Set([C2.id]);
  const talent = notices({ items, opps: opportunities(p), reminderDays: [7, 3, 1, 0], today: TODAY, mine });
  assert.ok(talent.every((n) => n.kind !== 'opportunity' && n.kind !== 'urgent'), 'talent do not see team coordination items');
  assert.ok(talent.filter((n) => n.itemId).every((n) => items.find((i) => i.id === n.itemId)!.people.some((x) => x.id === C2.id)), 'only their own schedules');
  assert.ok(mySchedule(items, mine, TODAY).every((i) => i.people.some((x) => x.id === C2.id)));
  const months = planningMonths(items, TODAY);
  assert.ok(months.length >= 13, 'at least 12 months ahead');
});

test('content calendar: stakeholder copy has only published, stakeholder-visible, approved events', () => {
  const pub = calendarContent({
    events: [ev({ id: 'P1' }), ev({ id: 'P2', visibility: 'internal' }), ev({ id: 'P3', approval: 'proposed' }), ev({ id: 'P4', published: false }), ev({ id: 'P5', notes: 'secret', personnel: ['Staff name'] })],
    characters: INITIAL_CHARACTERS,
  });
  assert.deepEqual(pub.events.map((e) => e.id).sort(), ['P1', 'P5']);
  const j = JSON.stringify(pub);
  assert.ok(!j.includes('secret') && !j.includes('Staff name'), 'internal notes and personnel never copied');
  const internal = calendarContent({ events: [ev({ id: 'P2', visibility: 'internal' })], characters: INITIAL_CHARACTERS, internal: true });
  assert.equal(internal.events[0].internal, true);
});

test('content calendar: stakeholder copy — plain statuses, no coordination details, nothing internal', async () => {
  const { redactForPublic } = await import('./productionAlignment.ts');
  const { stakeholderStatus } = await import('./contentCalendar.ts');
  const e9 = INITIAL_EPISODES.find((e) => e.number === 9 && !e.episodeLabel)!;
  const p = build({
    records: [{ id: e9.id, team: { coordinator: { name: 'Coordinator Z', confirmed: true } }, productionNotes: 'Internal note XYZ' }],
    events: [
      ev({ id: 'EVA', status: 'Ongoing', date: TODAY, coordinator: 'Coord Q', productionNotes: 'Bring lights QQQ', coordination: 'Book crane\nConfirm cast', history: [{ at: '2026-11-29T00:00:00Z', by: 'Editor Name', action: 'Created' }] as any }),
      ev({ id: 'EVB', status: 'Confirmed', date: '2026-12-12' }),
      ev({ id: 'EVC', status: 'Completed', date: '2026-11-20' }),
    ],
  });
  const pub = redactForPublic(p);
  const text = JSON.stringify(pub);
  ['Coord Q', 'Bring lights QQQ', 'Book crane', 'Editor Name', 'Coordinator Z', 'Internal note XYZ'].forEach((x) => assert.ok(!text.includes(x), `${x} is not published`));
  const items = calendarItems(pub);
  const allowed = ['Scheduled', 'In Production', 'For Review', 'Completed', 'Published', 'Cancelled'];
  assert.ok(items.every((i) => allowed.includes(i.status)), `only stakeholder statuses: ${[...new Set(items.map((i) => i.status))].join(', ')}`);
  assert.ok(items.every((i) => !i.pending && !i.coordination.length && !i.coordinator && !i.notes));
  assert.equal(items.find((i) => i.ref === 'EVA')!.status, 'In Production');
  assert.equal(items.find((i) => i.ref === 'EVB')!.status, 'Scheduled');
  assert.equal(items.find((i) => i.ref === 'EVC')!.status, 'Completed');
  // internal copy keeps the working statuses
  assert.ok(calendarItems(p).some((i) => i.status === 'Confirmed'));
  // "Published" only when the content was actually released — never from a date
  assert.equal(stakeholderStatus({ source: 'release', status: 'Target', start: '2026-01-01', end: '2026-01-01', confirmed: false }, TODAY, false), 'Scheduled');
  assert.equal(stakeholderStatus({ source: 'release', status: 'Target', start: '2026-01-01', end: '2026-01-01', confirmed: false }, TODAY, true), 'Published');
  assert.equal(stakeholderStatus({ source: 'episode', status: 'Completed', start: '2026-01-01', end: '2026-01-01', confirmed: true }, TODAY, false), 'Completed');
  assert.equal(stakeholderStatus({ source: 'episode', status: 'For Review', start: '2026-12-20', end: '2026-12-20', confirmed: true }, TODAY, false), 'For Review');
  assert.equal(stakeholderStatus({ source: 'episode', status: 'Confirmed', start: TODAY, end: TODAY, confirmed: true }, TODAY, false), 'In Production');
  assert.equal(stakeholderStatus({ source: 'event', status: 'Cancelled', start: TODAY, end: TODAY, confirmed: false }, TODAY, false), 'Cancelled');
  // the overview offers expected publications instead of internal coordination
  assert.equal(typeof overview(items, [], TODAY).releases, 'number');
});
