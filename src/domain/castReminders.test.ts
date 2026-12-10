/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Character, Episode, EpisodeProduction } from '../types/index.ts';
import { confirmedShoots, dueReminders, reminderEmail, reminderKey, reminderPlan, thresholdFor } from './castReminders.ts';
import { comingUp, productionSummary } from './clientOverview.ts';
import { castAnnouncements, type PortalProduction } from './productionAlignment.ts';

const ep = (o: Partial<Episode>): Episode => ({
  id: 'E1',
  number: 1,
  title: 'Foundations',
  topic: 'Why footings matter',
  scopeOfWork: '',
  shootStart: '2026-12-20',
  shootEnd: '2026-12-21',
  releaseDate: '',
  location: 'Bahay site',
  director: '',
  status: 'Scheduled' as Episode['status'],
  scopeStatus: 'Not Started' as Episode['scopeStatus'],
  remarks: '',
  characters: ['C1', 'C2'],
  ...o,
});
const chars: Character[] = [
  { id: 'C1', name: 'Engineer Ana', createdAt: '', actor: 'Maria Santos', talentEmail: 'maria@example.com' },
  { id: 'C2', name: 'Kuya Ben', createdAt: '', actor: 'Ben Cruz' },
  { id: 'C3', name: 'Lola', createdAt: '', actor: 'Maria Santos', talentEmail: 'MARIA@example.com' },
];

test('cast reminders: only confirmed shoots, only cast with an email', () => {
  const eps = [
    ep({}),
    ep({ id: 'E2', number: 2, status: 'Tentative' as Episode['status'], shootStart: '2026-12-15', shootEnd: '2026-12-15' }),
    ep({ id: 'E3', number: 3, status: 'Completed' as Episode['status'] }),
    ep({ id: 'E4', number: 4, status: 'Tentative' as Episode['status'], shootStart: '2026-12-30', shootEnd: '2026-12-30' }),
    ep({ id: 'E5', number: 5, shootStart: '2026-12-01', shootEnd: '2026-12-01' }), // already past
  ];
  // E4: tentative on the episode, but a manager approved the dates
  const recs: EpisodeProduction[] = [{ id: 'E4', approval: { start: '2027-01-05', end: '2027-01-06', by: 'D', at: '2026-12-01T00:00:00Z' } } as EpisodeProduction];
  const s = confirmedShoots(eps, recs, chars, '2026-12-10');
  assert.deepEqual(
    s.map((x) => [x.code, x.start]),
    [
      ['EP 01', '2026-12-20'],
      ['EP 04', '2027-01-05'],
    ],
  );
  assert.equal(s[0].cast.length, 2);
  assert.equal(s[0].cast[0].email, 'maria@example.com');
  assert.equal(s[0].cast[1].email, undefined);
});

test('cast reminders: thresholds 30/14/7/3, one per person, never twice, reset on reschedule', () => {
  assert.equal(thresholdFor(40), undefined);
  assert.equal(thresholdFor(30), 30);
  assert.equal(thresholdFor(20), 30);
  assert.equal(thresholdFor(14), 14);
  assert.equal(thresholdFor(10), 14);
  assert.equal(thresholdFor(7), 7);
  assert.equal(thresholdFor(3), 3);
  assert.equal(thresholdFor(1), 3);
  assert.equal(thresholdFor(-1), undefined);

  // one person playing two characters in the same episode → one email listing both
  const shoots = confirmedShoots([ep({ characters: ['C1', 'C2', 'C3'] })], [], chars, '2026-12-10');
  const due = dueReminders(shoots, '2026-12-10', new Set());
  assert.equal(due.length, 1);
  assert.equal(due[0].threshold, 14);
  assert.equal(due[0].daysLeft, 10);
  assert.deepEqual(due[0].characters, ['Engineer Ana', 'Lola']);
  assert.equal(due[0].key, reminderKey('E1', '2026-12-20', 14, 'maria@example.com'));

  // already sent → nothing due; the next milestone (7 days) becomes due on Dec 13
  const sent = new Set([due[0].key]);
  assert.equal(dueReminders(shoots, '2026-12-11', sent).length, 0);
  const d7 = dueReminders(shoots, '2026-12-13', sent);
  assert.equal(d7.length, 1);
  assert.equal(d7[0].threshold, 7);

  // rescheduled to a new date → a new set of reminders
  const moved = confirmedShoots([ep({ characters: ['C1'], shootStart: '2026-12-23', shootEnd: '2026-12-23' })], [], chars, '2026-12-10');
  assert.equal(dueReminders(moved, '2026-12-10', sent).length, 1);

  // the plan shows sent / due / scheduled / skipped
  const plan = reminderPlan(shoots[0], '2026-12-13', sent);
  assert.deepEqual(
    plan.map((p) => [p.threshold, p.date, p.state]),
    [
      [30, '2026-11-20', 'skipped'],
      [14, '2026-12-06', 'sent'],
      [7, '2026-12-13', 'due'],
      [3, '2026-12-17', 'scheduled'],
    ],
  );
});

test('cast reminders: email text uses only the record facts', () => {
  const [s] = confirmedShoots([ep({ characters: ['C1'] })], [{ id: 'E1', callTime: '07:30' } as EpisodeProduction], chars, '2026-12-10');
  const [r] = dueReminders([s], '2026-12-17', new Set());
  const m = reminderEmail(r, 'https://app.example.com/');
  assert.match(m.subject, /EP 01 shoot in 3 days \(December 20, 2026\)/);
  assert.match(m.text, /Hi Maria Santos,/);
  assert.match(m.text, /Your character: Engineer Ana/);
  assert.match(m.text, /Call time: 7:30 AM/);
  assert.match(m.text, /Location: Bahay site/);
  assert.match(m.text, /https:\/\/app\.example\.com\/#\/portal\/production/);
  assert.match(m.html, /Engineer Ana/);
  assert.doesNotMatch(m.html, /<script/);
});

const prod = (): PortalProduction =>
  ({
    asOf: '2026-12-10T00:00:00Z',
    today: '2026-12-10',
    milestones: [],
    characters: [],
    alerts: [],
    episodes: [
      { id: 'A', number: 1, code: 'EP 01', title: 'Done', status: 'Completed', shown: { start: '2026-11-01', end: '2026-11-01', kind: 'actual' }, cast: [] },
      { id: 'B', number: 2, code: 'EP 02', title: 'Walls', status: 'Confirmed', shown: { start: '2026-12-20', end: '2026-12-21', kind: 'confirmed' }, cast: [{ id: 'C1', name: 'Engineer Ana', actor: 'Maria Santos', availability: 'Pending' }] },
      { id: 'C', number: 3, code: 'EP 03', title: 'Roof', status: 'Tentative', shown: { start: '2026-12-15', end: '2026-12-15', kind: 'target' }, cast: [] },
      { id: 'D', number: 4, code: 'EP 04', title: 'Far', status: 'Tentative', shown: { start: '2027-06-01', end: '2027-06-01', kind: 'projected' }, cast: [] },
    ],
    edu: [{ library: { status: 'Published' } }, { library: { status: 'Not yet released' } }],
  }) as unknown as PortalProduction;

test('client announcement and overview: upcoming shoots with cast, both workstreams', () => {
  const a = castAnnouncements(prod());
  assert.deepEqual(
    a.map((x) => [x.episode.code, x.confirmed, x.daysLeft]),
    [
      ['EP 03', false, 5],
      ['EP 02', true, 10],
    ],
  );
  assert.deepEqual(a[1].cast, [{ name: 'Engineer Ana', actor: 'Maria Santos' }]);

  const s = productionSummary(prod(), '2026-12-10')!;
  assert.equal(s.completed, 1);
  assert.equal(s.total, 4);
  assert.equal(s.confirmed, 1);
  assert.equal(s.released, 1);
  assert.equal(s.next!.episode.code, 'EP 03');

  const snap = {
    milestones: [
      { label: 'Roof deck pour', target: '2026-12-18', targetText: '', status: 'Upcoming', progress: 0, commitment: 'Target', revised: false },
      { label: 'Footings', target: '2026-11-01', targetText: '', status: 'Completed', progress: 100, commitment: 'Confirmed', revised: false },
    ],
    activities: [
      { name: 'Wall plastering', phase: '', category: 'Masonry', start: '2026-12-12', finish: '2026-12-19', status: 'Upcoming', progress: 0, commitment: 'Confirmed' },
      { name: 'Formworks', phase: '', category: 'Structural', start: '2026-12-01', finish: '2026-12-12', status: 'In Progress', progress: 40, commitment: '' },
    ],
  } as any;
  const c = comingUp(snap, prod(), '2026-12-10');
  assert.deepEqual(
    c.map((x) => [x.date, x.stream, x.kind, x.tentative]),
    [
      ['2026-12-12', 'construction', 'Work starts', false],
      ['2026-12-15', 'production', 'Shoot', true],
      ['2026-12-18', 'construction', 'Milestone', true],
      ['2026-12-20', 'production', 'Shoot', false],
    ],
  );
});

test('client overview: coming-up list keeps both workstreams when one has many dates', () => {
  const snap = {
    milestones: [],
    activities: Array.from({ length: 12 }, (_, i) => ({ name: `Work ${i}`, phase: '', category: 'X', start: `2026-12-${String(11 + i).padStart(2, '0')}`, finish: '2026-12-30', status: 'Upcoming', progress: 0, commitment: '' })),
  } as any;
  const c = comingUp(snap, prod(), '2026-12-10', 45, 8);
  assert.equal(c.length, 8);
  assert.equal(c.filter((x) => x.stream === 'production').length, 2, 'both upcoming shoots kept');
  assert.equal(c.filter((x) => x.stream === 'construction').length, 6);
  assert.deepEqual(c.map((x) => x.date), [...c.map((x) => x.date)].sort());
});
