/* =====================================================================
   CONVENGERS BAHAY BUILD — Integrated Monthly Project & Production
   Alignment presentation. Self-contained: no libraries, no network
   (except the brand web fonts, which fall back to system fonts).

   DATA RULES (enforced by the design of this file):
   - Nothing is calculated as "progress" unless the PM enters it.
   - Every list item carries a basis (Actual / Confirmed / Projected /
     Tentative / Pending). Baseline items imported from the Master
     Project Tracker carry a `src` tag so they can be verified.
   - Empty sections show placeholders, never invented content.
   - Automatic alerts are derived from dates already in the data and
     are labelled AUTO.
   - Each reporting month is a separate record; creating a new month
     copies forward open items and keeps every earlier month intact.
   ===================================================================== */
(function () {
'use strict';

/* ------------------------------------------------------------------ */
/* 0. Capture the document source before anything renders, so the deck */
/*    can re-save itself (download / shared artifact) with new data.   */
/* ------------------------------------------------------------------ */
const SOURCE_HTML = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
const IMG = window.__IMG__ || {};
const STORAGE_KEY = 'convengers.monthlyAlignment.v1';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

/* ------------------------------------------------------------------ */
/* 1. Utilities                                                        */
/* ------------------------------------------------------------------ */
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = (o) => JSON.parse(JSON.stringify(o));
const uid = (p = 'i') => p + Math.random().toString(36).slice(2, 9);
const pad = (n) => String(n).padStart(2, '0');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MON3 = MONTHS.map((m) => m.slice(0, 3));
const isoOf = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseIso = (s) => { if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (iso, n) => { const d = parseIso(iso); d.setDate(d.getDate() + n); return isoOf(d); };
const diffDays = (a, b) => Math.round((parseIso(b) - parseIso(a)) / 86400000);
const fmtD = (iso, withYear) => { const d = parseIso(iso); if (!d) return ''; return MON3[d.getMonth()] + ' ' + d.getDate() + (withYear ? ', ' + d.getFullYear() : ''); };
const fmtRange = (a, b) => {
  if (!a) return '';
  if (!b || b === a) return fmtD(a, true);
  const A = parseIso(a), B = parseIso(b);
  if (A.getFullYear() !== B.getFullYear()) return fmtD(a, true) + ' – ' + fmtD(b, true);
  if (A.getMonth() === B.getMonth()) return MON3[A.getMonth()] + ' ' + A.getDate() + '–' + B.getDate() + ', ' + A.getFullYear();
  return fmtD(a) + ' – ' + fmtD(b) + ', ' + A.getFullYear();
};
const monthLabel = (ym) => { if (!ym) return ''; const [y, m] = ym.split('-').map(Number); return MONTHS[m - 1] + ' ' + y; };
const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const monthBounds = (ym) => { const [y, m] = ym.split('-').map(Number); return [isoOf(new Date(y, m - 1, 1)), isoOf(new Date(y, m, 0))]; };
const overlaps = (s1, e1, s2, e2) => s1 && s2 && s1 <= (e2 || s2) && s2 <= (e1 || s1);
const todayIso = () => isoOf(new Date());
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => (a[k] == null ? (a[k] = {}) : a[k]), o); t[last] = v; };
const ph = (t) => `<span class="ph">[${esc(t)}]</span>`;
const val = (v, t) => (v != null && String(v).trim() !== '' ? esc(v) : ph(t));

const ICON = {
  build: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6"/></svg>',
  crane: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 21V4l12 3H6M6 7l4 0M17 7v5M15 12h4v3h-4zM3 21h8"/></svg>',
  clap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 10h18v10H3zM3 10l2-5 16-2 .5 3.5M8 4.5l3 4.5M13.5 3.8l3 4.6"/></svg>',
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="2" y="7" width="14" height="11" rx="2"/><path d="M16 11l6-3v9l-6-3"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12l5 5 9-10"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>',
  truck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M2 6h12v10H2zM14 10h4l3 3v3h-7"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s7-6 7-12a7 7 0 10-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>',
  ruler: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2"/></svg>',
  hard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 17h18v2H3zM5 17a7 7 0 0114 0M10 10V6h4v4"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l10 18H2zM12 10v5M12 18v.5"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M16 4a3.5 3.5 0 010 7M18 14c2.5.5 4 2.5 4 6"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 4h7a3 3 0 013 3v13a2 2 0 00-2-2H4zM20 4h-6M20 4v14h-6"/></svg>',
  film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 14a4 4 0 005.6 0l3-3a4 4 0 00-5.6-5.6l-1 1M14 10a4 4 0 00-5.6 0l-3 3a4 4 0 005.6 5.6l1-1"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 21V4M5 4h12l-2 4 2 4H5"/></svg>',
};

/* ------------------------------------------------------------------ */
/* 2. Vocabularies                                                     */
/* ------------------------------------------------------------------ */
const HEALTH = {
  none: { label: 'Not yet assessed', cls: 'none' },
  green: { label: 'On Track', cls: 'green' },
  yellow: { label: 'Needs Attention', cls: 'yellow' },
  red: { label: 'Critical', cls: 'red' },
  gray: { label: 'Not Yet Started', cls: 'gray' },
};
const BASIS = ['Actual', 'Confirmed', 'Projected', 'Tentative', 'Pending'];
const EVSTATUS = {
  scheduled: { label: 'Scheduled', color: 'var(--blue)', chip: 'blue' },
  completed: { label: 'Completed', color: 'var(--green)', chip: 'green' },
  tentative: { label: 'Tentative', color: 'var(--yellow-s)', chip: 'yellow' },
  urgent: { label: 'Requires immediate coordination', color: 'var(--red)', chip: 'red' },
  unconfirmed: { label: 'No confirmed schedule', color: '#65678b', chip: 'gray' },
};
const C_TYPES = ['Milestone', 'Site activity', 'Concrete pour', 'Inspection', 'Delivery', 'Engineering deadline', 'Work stoppage', 'Meeting', 'Other'];
const P_TYPES = ['Educational + film shoot', 'Educational content shoot', 'Film sequence shoot', 'Standalone episode shoot', 'Episode shoot', 'Cast coordination', 'Script reading', 'Script deadline', 'Production meeting', 'Location preparation', 'Post-production', 'Stakeholder presentation', 'Event', 'Other'];
const READY = {
  ready: { label: 'Ready', chip: 'green' },
  atrisk: { label: 'At risk', chip: 'yellow' },
  notready: { label: 'Not ready', chip: 'red' },
  notassessed: { label: 'Not assessed', chip: 'none' },
  done: { label: 'Shot / completed', chip: 'blue' },
};
const SEV = ['Low', 'Medium', 'High', 'Critical'];
const STEP_VALS = { '': 'Not reported', pending: 'Not started', progress: 'In progress', done: 'Done', issue: 'Issue / blocked', na: 'N/A' };
const STEP_COLORS = { done: 'var(--green)', progress: 'var(--yellow-s)', issue: 'var(--red)', pending: '#545673', '': '#262147' };
const STEPS = [
  { k: 'script', label: 'Script development', grp: 'A' },
  { k: 'approval', label: 'Script approval', grp: 'A' },
  { k: 'edu', label: 'Educational content validation', grp: 'A', only: 'edu-film' },
  { k: 'board', label: 'Storyboard & scene preparation', grp: 'A' },
  { k: 'cast', label: 'Cast availability confirmed', grp: 'B' },
  { k: 'loc', label: 'Location confirmed', grp: 'B' },
  { k: 'shootEdu', label: 'Educational segment shot (1:30)', grp: 'C', only: 'edu-film' },
  { k: 'shootFilm', label: 'Film / story segment shot (1:30)', grp: 'C', only: 'edu-film' },
  { k: 'shoot', label: 'Standalone episode shot', grp: 'C', only: 'standalone' },
  { k: 'edit', label: 'Editing', grp: 'D' },
  { k: 'review', label: 'Review', grp: 'D' },
  { k: 'revise', label: 'Revisions', grp: 'D' },
  { k: 'final', label: 'Final approval', grp: 'D' },
  { k: 'delivered', label: 'Content delivered', grp: 'D' },
];
const STEP_GROUPS = { A: 'Episode development', B: 'Production preparation', C: 'Production execution', D: 'Post-production' };
const STAGES = {
  notreported: { label: 'Not reported', color: '#312a5a', fg: '#c7cbd6' },
  notstarted: { label: 'Not started', color: '#565876', fg: '#fff' },
  dev: { label: 'In development', color: '#d9a93a', fg: '#1a1400' },
  ready: { label: 'Ready to shoot', color: '#3d8bff', fg: '#fff' },
  shooting: { label: 'Shooting', color: '#c266ff', fg: '#14062e' },
  shot: { label: 'Shot', color: '#7a20f5', fg: '#fff' },
  post: { label: 'Post-production', color: '#22c3d6', fg: '#03262b' },
  delivered: { label: 'Delivered', color: '#2fc46b', fg: '#06210f' },
};

const SLIDES = [
  { id: 's1', ws: 'O', short: 'Cover', title: 'Convengers Bahay Build' },
  { id: 's2', ws: 'O', short: 'Overview', title: 'The Bigger Picture' },
  { id: 's3', ws: 'O', short: 'Framework', title: 'One Project. Two Workstreams.' },
  { id: 's4', ws: 'C', short: 'Construction', title: 'Building Progress Report' },
  { id: 's5', ws: 'C', short: 'Look-ahead', title: "What's Next in Construction?" },
  { id: 'smep', ws: 'C', short: 'MEP alignment', title: 'MEP Design Alignment' },
  { id: 's6', ws: 'P', short: 'Production', title: 'Behind the Scenes of Convengers' },
  { id: 's7', ws: 'P', short: 'Shoot calendar', title: 'Upcoming Shoots & Production Activities' },
  { id: 's8', ws: 'I', short: 'Integration', title: 'Where Construction Meets Production' },
  { id: 's9', ws: 'I', short: 'Shared calendar', title: 'One Shared Project Calendar' },
  { id: 's10', ws: 'I', short: 'Risks & decisions', title: 'What Needs Our Attention?' },
  { id: 's11', ws: 'O', short: 'Outlook', title: 'The Road Ahead' },
  { id: 's12', ws: 'O', short: 'Closing', title: 'Building Together. Creating Together.' },
];
const NAV = [
  { label: 'Monthly overview', slide: 1, color: '#ecebf5' },
  { label: 'Construction', slide: 3, color: 'var(--con)' },
  { label: 'Production', slide: 6, color: 'var(--pro)' },
  { label: 'Integrated coordination', slide: 8, color: 'linear-gradient(135deg,var(--con) 50%,var(--pro) 50%)' },
  { label: 'Next month outlook', slide: 11, color: '#ecebf5' },
];

/* ------------------------------------------------------------------ */
/* 3. Data model                                                       */
/* ------------------------------------------------------------------ */
const BASELINE = JSON.parse($('#deck-baseline').textContent || '{}');

function emptyReport(month) {
  return {
    info: { month, period: '', presentationDate: '', preparedBy: 'Project Manager', note: '' },
    overall: { health: 'none', summary: '' },
    construction: {
      status: 'none', phase: '', progressActual: '', progressPlanned: '', progressAsOf: '', summary: '',
      accomplishments: [], ongoing: [], pending: [], milestones: [], concerns: [], lookahead: [],
      mepItems: [], mepMeeting: '', mepAttendees: '',
    },
    production: {
      status: 'none', summary: '',
      prep: [
        { id: uid('pp'), area: 'Cast availability', status: 'none', note: 'Not confirmed — confirm with each cast member' },
        { id: uid('pp'), area: 'Crew availability', status: 'none', note: '' },
        { id: uid('pp'), area: 'Location coordination', status: 'none', note: '' },
        { id: uid('pp'), area: 'Props & costumes', status: 'none', note: '' },
        { id: uid('pp'), area: 'Shooting requirements', status: 'none', note: '' },
      ],
      episodes: [], broll: null,
    },
    calendar: [],
    integration: { timeSensitive: [], flexible: [], alerts: [] },
    risks: [], decisions: [],
    outlook: { construction: [], production: [], top5: [] },
    closing: { accomplishments: [], shared: [], nextSteps: [], commitments: [] },
    meta: { createdAt: new Date().toISOString(), baseline: '' },
  };
}

function baselineReport() {
  const r = emptyReport('2026-11');
  const B = clone(BASELINE);
  r.info.period = 'November 1 – 30, 2026';
  r.construction.milestones = B.milestones || [];
  r.construction.lookahead = B.lookahead || [];
  r.construction.ongoing = B.ongoing || [];
  r.production.episodes = B.episodes || [];
  r.production.broll = B.broll || null;
  r.calendar = B.calendar || [];
  r.integration.timeSensitive = B.timeSensitive || [];
  r.integration.flexible = B.flexible || [];
  r.integration.alerts = B.alerts || [];
  r.risks = B.risks || [];
  r.meta.baseline = 'Master Project Tracker snapshot · Nov 9, 2026';
  return r;
}

function newStore() {
  const r = baselineReport();
  return { schema: 1, activeMonth: r.info.month, months: { [r.info.month]: r }, updatedAt: '' };
}

let STORE = null;
let artifactNS = null;
let downloadsNS = null;
let dirtyFile = false;

function loadStore() {
  let embedded = null, local = null;
  try { embedded = JSON.parse($('#deck-data').textContent); } catch (e) { embedded = null; }
  try { const raw = localStorage.getItem(STORAGE_KEY); local = raw ? JSON.parse(raw) : null; } catch (e) { local = null; }
  const valid = (s) => s && s.months && typeof s.months === 'object' && Object.keys(s.months).length;
  if (valid(local) && (!valid(embedded) || (local.updatedAt || '') > (embedded.updatedAt || ''))) {
    STORE = local;
    if (valid(embedded)) setTimeout(() => toast('Opened your newer draft saved on this device.'), 600);
  } else if (valid(embedded)) STORE = embedded;
  else STORE = newStore();
  if (!STORE.months[STORE.activeMonth]) STORE.activeMonth = Object.keys(STORE.months).sort().pop();
  // reports saved before the MEP alignment slide existed
  Object.values(STORE.months).forEach((r) => { const c = r.construction || (r.construction = {}); if (!Array.isArray(c.mepItems)) c.mepItems = []; if (c.mepMeeting == null) c.mepMeeting = ''; if (c.mepAttendees == null) c.mepAttendees = ''; });
}

const R = () => STORE.months[STORE.activeMonth];
let saveTimer = null;
function touch() {
  STORE.updatedAt = new Date().toISOString();
  dirtyFile = true;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(STORE)); } catch (e) { /* storage may be blocked */ }
  updateSaveState();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(renderAll, 220);
}
function updateSaveState() {
  const el = $('#savestate');
  if (!el) return;
  let local = false;
  try { local = !!localStorage.getItem(STORAGE_KEY); } catch (e) { local = false; }
  el.textContent = dirtyFile ? (local ? 'Saved on this device · not yet in file' : 'Unsaved changes') : 'All changes saved';
  el.classList.toggle('dirty', dirtyFile);
}

/* Derived dates */
const R_month = () => R().info.month;
const nextMonth = () => shiftMonth(R_month(), 1);
const asOf = () => R().info.presentationDate || todayIso();
const periodText = () => R().info.period || monthLabel(R_month());

/* ------------------------------------------------------------------ */
/* 4. UI state                                                         */
/* ------------------------------------------------------------------ */
const UI = {
  slide: 0, prev: 0, back: null,
  cal7: null, cal9: null,
  cal7Status: Object.keys(EVSTATUS),
  layers9: { C: true, P: true },
  epFilter: 'all',
  riskArea: 'All', riskStatus: 'open',
  tsFilter: 'upcoming',
  ws: 'All', basis: BASIS.slice(), showSrc: true,
  drawerTab: 'info',
  mepDisc: 'all', mepSheet: null,
};
const passBasis = (it) => !it || !it.basis || UI.basis.includes(it.basis);
const passWs = (ws) => UI.ws === 'All' || ws === UI.ws || ws === 'Integrated' || UI.ws === 'Integrated';

/* ------------------------------------------------------------------ */
/* 5. Episode logic                                                    */
/* ------------------------------------------------------------------ */
const stepsFor = (ep) => STEPS.filter((s) => !s.only || s.only === ep.kind);
function epStage(ep) {
  const st = ep.steps || {};
  const v = (k) => st[k] || '';
  const shootKeys = ep.kind === 'standalone' ? ['shoot'] : ['shootEdu', 'shootFilm'];
  const any = stepsFor(ep).some((s) => v(s.k) !== '');
  if (!any) return 'notreported';
  if (v('delivered') === 'done') return 'delivered';
  if (['edit', 'review', 'revise', 'final', 'delivered'].some((k) => v(k) === 'done' || v(k) === 'progress')) return 'post';
  if (shootKeys.every((k) => v(k) === 'done')) return 'shot';
  if (shootKeys.some((k) => v(k) === 'done' || v(k) === 'progress')) return 'shooting';
  if (v('approval') === 'done' && v('cast') === 'done' && v('loc') === 'done') return 'ready';
  if (['script', 'approval', 'edu', 'board'].some((k) => v(k) === 'done' || v(k) === 'progress')) return 'dev';
  return 'notstarted';
}
const epIssue = (ep) => Object.values(ep.steps || {}).includes('issue');
const epLabel = (ep) => 'Ep ' + pad(ep.n) + ' · ' + ep.title;
const epByN = (n) => R().production.episodes.find((e) => String(e.n) === String(n));

/* ------------------------------------------------------------------ */
/* 6. Automatic alerts (derived from dates already in the data)        */
/* ------------------------------------------------------------------ */
function autoAlerts() {
  const r = R(), A = asOf(), out = [], seen = new Set();
  const push = (a) => { if (seen.has(a.key)) return; seen.add(a.key); out.push(Object.assign({ auto: true, status: 'Auto-flag' }, a)); };
  const shootTypes = (e) => /shoot/i.test(e.type);
  r.construction.milestones.forEach((m) => {
    if (m.status === 'completed') return;
    const end = m.end || m.start;
    if (!m.start) return;
    if (end < A && m.status === 'delayed') push({ key: 'mp' + m.id, issue: 'Milestone delayed — no revised date yet: ' + m.label + ' (was ' + fmtRange(m.start, m.end) + ')', workstream: 'Construction', action: 'Set the revised target date in the milestone register', owner: m.owner || '', target: A, severity: m.critical ? 'High' : 'Medium' });
    else if (end < A) push({ key: 'mp' + m.id, issue: 'Milestone date passed — status not updated: ' + m.label + ' (' + fmtRange(m.start, m.end) + ')', workstream: 'Construction', action: 'Record the actual status, or the revised target date', owner: m.owner || '', target: A, severity: m.critical ? 'High' : 'Medium' });
    else if (m.start >= A && diffDays(A, m.start) <= 14) push({ key: 'ma' + m.id, issue: 'Construction milestone approaching in ' + diffDays(A, m.start) + ' days: ' + m.label, workstream: 'Construction', action: 'Confirm readiness and check whether an educational shoot should cover it', owner: m.owner || '', target: m.start, severity: m.critical ? 'High' : 'Medium' });
  });
  r.integration.timeSensitive.forEach((t) => {
    if (!t.start || ['ready', 'done'].includes(t.readiness)) return;
    const d = diffDays(A, t.start);
    if (d >= 0 && d <= 60) push({ key: 'ts' + t.id, issue: 'Educational shoot needs actual site progress: Ep ' + pad(t.episode) + ' — ' + t.milestone + ' (shoot window from ' + fmtD(t.start, true) + ')', workstream: 'Integrated', action: 'Confirm the site condition "' + (t.condition || 'required stage') + '" with the construction team, then confirm the shoot date', owner: t.coordinator || '', target: t.start, severity: d <= 14 ? 'High' : 'Medium' });
  });
  const stoppages = r.calendar.filter((e) => e.layer === 'C' && e.type === 'Work stoppage');
  r.calendar.forEach((e) => {
    if (e.layer !== 'P') return;
    const end = e.end || e.start;
    if (shootTypes(e) && (e.status === 'scheduled' || e.status === 'tentative') && end && end < A)
      push({ key: 'pp' + e.id, issue: 'Shoot date passed — completion not recorded: ' + e.title + ' (' + fmtRange(e.start, e.end) + ')', workstream: 'Production', action: 'Record whether the shoot was completed, or reschedule it', owner: e.owner || '', target: A, severity: 'Medium' });
    if (e.cast && !e.castConfirmed && e.start >= A && diffDays(A, e.start) <= 21)
      push({ key: 'pc' + e.id, issue: 'Cast availability not confirmed for ' + e.title + ' (' + fmtRange(e.start, e.end) + ')', workstream: 'Production', action: 'Confirm availability with each cast member', owner: e.owner || '', target: addDays(e.start, -7) < A ? A : addDays(e.start, -7), severity: diffDays(A, e.start) <= 7 ? 'High' : 'Medium' });
    if (e.status === 'urgent' && end >= A)
      push({ key: 'pu' + e.id, issue: 'Requires immediate coordination: ' + e.title, workstream: 'Production', action: e.notes || 'Coordinate schedule with the director, cast and site team', owner: e.owner || '', target: e.start, severity: 'High' });
    stoppages.forEach((s) => {
      if (overlaps(e.start, e.end, s.start, s.end) && e.status !== 'completed')
        push({ key: 'ps' + e.id + s.id, issue: 'Production activity falls inside a site work stoppage: ' + e.title, workstream: 'Integrated', action: 'Confirm site access, or move to a non-time-sensitive shoot', owner: e.owner || '', target: e.start, severity: 'High' });
    });
  });
  stoppages.forEach((s) => {
    const end = s.end || s.start;
    if (end >= A && diffDays(A, s.start) <= 60)
      push({ key: 'st' + s.id, issue: 'Site access limitation: ' + s.title + ' (' + fmtRange(s.start, s.end) + ')', workstream: 'Integrated', action: 'No site-dependent educational shoots in this window; plan non-time-sensitive content or post-production', owner: s.owner || '', target: s.start, severity: 'Medium' });
  });
  r.construction.lookahead.forEach((l) => {
    if (!l.affectsShoot || /stoppage/i.test(l.activity)) return;
    push({ key: 'la' + l.id, issue: 'Construction activity flagged as affecting production: ' + l.activity + (l.schedule ? ' (' + l.schedule + ')' : ''), workstream: 'Integrated', action: 'Agree shoot timing / access with the site team', owner: l.owner || '', target: l.start || '', severity: 'Medium' });
  });
  // Coverage opportunities: key site events soon with no production activity linked or on the same day
  r.calendar.forEach((c) => {
    if (c.layer !== 'C' || !['Concrete pour', 'Inspection', 'Milestone'].includes(c.type) || c.status === 'completed') return;
    if (!c.start || c.start < A || diffDays(A, c.start) > 30) return;
    const linked = r.calendar.some((p) => p.layer === 'P' && (p.link === c.id || overlaps(p.start, p.end, c.start, c.end)));
    if (!linked) push({ key: 'co' + c.id, issue: 'Coverage opportunity: ' + c.title + ' on ' + fmtRange(c.start, c.end) + ' — no educational shoot linked', workstream: 'Integrated', action: 'Director to confirm whether this activity needs educational coverage', owner: '', target: addDays(c.start, -5) < A ? A : addDays(c.start, -5), severity: 'Low' });
  });
  const so = { Critical: 0, High: 1, Medium: 2, Low: 3 };
  return out.sort((a, b) => so[a.severity] - so[b.severity] || String(a.target).localeCompare(String(b.target)));
}
const allAlerts = () => {
  const manual = R().integration.alerts.map((a) => Object.assign({}, a, { severity: cap(a.severity) }));
  return manual.concat(autoAlerts()).filter((a) => passWs(a.workstream));
};
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : 'Medium');
const sevColor = (s) => ({ Critical: 'var(--red)', High: 'var(--orange)', Medium: 'var(--yellow-s)', Low: '#65678b' }[cap(s)] || '#65678b');
const isOpen = (st) => !/resolved|closed|decided/i.test(st || '');

/* ------------------------------------------------------------------ */
/* 7. Shared render helpers                                            */
/* ------------------------------------------------------------------ */
const healthChip = (h, lg) => { const x = HEALTH[h] || HEALTH.none; return `<span class="chip fill ${x.cls} ${lg ? 'lg' : ''}">${esc(x.label)}</span>`; };
const basisTag = (b) => (b ? `<span class="basis ${esc(b)}">${esc(b)}</span>` : '');
const srcTag = (s) => (s ? `<span class="src" title="${esc(s)}">Tracker baseline</span>` : '');
const evChip = (s) => { const x = EVSTATUS[s] || EVSTATUS.unconfirmed; return `<span class="chip ${x.chip}">${esc(x.label)}</span>`; };
const pencil = (tab) => `<button class="pencil editonly" data-act="edit" data-tab="${tab}" title="Edit this section">${ICON.edit}</button>`;

function head(i, kickerText, titleHtml) {
  const s = SLIDES[i];
  const ws = s.ws === 'O' ? '' : s.ws;
  return `<div class="shead rise"><div><div class="kicker ${ws}"><span class="num">${pad(i + 1)}</span>${esc(kickerText)}</div><h2 class="stitle">${titleHtml}</h2></div>
  <div class="smeta"><div class="period">Reporting period · <b>${esc(periodText())}</b></div><div class="kicker" style="font-size:17px;letter-spacing:.14em">As of ${esc(fmtD(asOf(), true))}</div></div></div>
  <div class="hazard ${ws} rise d1"></div>`;
}
function foot(i) {
  return `<div class="sfoot"><img src="${IMG.emblem}" alt=""><b>Convengers Bahay Build</b> · Integrated Monthly Alignment<span class="sp"></span>${esc(monthLabel(R_month()))}<span>·</span><b>${pad(i + 1)} / ${SLIDES.length}</b></div>`;
}
function listRows(items, iconFor, emptyHtml, extra) {
  const vis = items.filter(passBasis);
  if (!vis.length) return emptyHtml;
  return `<div class="rows">${vis.map((it) => `<div class="row"><div class="ic">${iconFor(it)}</div><div class="tx">${esc(it.text)}<div class="meta">${it.cat ? `<span>${esc(it.cat)}</span>` : ''}${it.date ? `<span>· ${esc(fmtD(it.date, true))}</span>` : ''}${it.due ? `<span>· due ${esc(fmtD(it.due, true))}</span>` : ''}${it.owner ? `<span>· ${esc(it.owner)}</span>` : ''}${basisTag(it.basis)}${srcTag(it.src)}${extra ? extra(it) : ''}</div></div></div>`).join('')}</div>`;
}
const emptyBox = (title, bullets, compact) => `<div class="empty"><b>${esc(title)}</b>${bullets ? (compact ? `<div style="font-size:18px;line-height:1.35">${bullets.map(esc).join(' · ')}</div>` : `<ul>${bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`) : ''}<div style="margin-top:6px;font-size:17px">Awaiting PM input — add entries in <i>Edit data</i>.</div></div>`;

/* ------------------------------------------------------------------ */
/* 8. Slides                                                           */
/* ------------------------------------------------------------------ */
function s1() {
  const r = R();
  return `<div class="cover"><div class="grid"></div>
  <svg class="bolt" viewBox="0 0 1100 1000" aria-hidden="true"><defs><filter id="glow"><feGaussianBlur stdDeviation="4"/></filter></defs>
    <g fill="none" stroke="#c77dff" stroke-width="2.5" filter="url(#glow)" opacity=".8">
      <path d="M560 40 L520 160 L585 230 L540 360 L610 420"/><path d="M900 120 L830 250 L880 310 L800 430"/><path d="M1060 520 L940 540 L900 620 L780 650"/>
      <path d="M300 760 L420 700 L470 760 L600 720"/><path d="M980 860 L900 780 L820 810 L760 720"/></g>
    <g fill="none" stroke="#f0dcff" stroke-width="1.2" opacity=".9">
      <path d="M560 40 L520 160 L585 230 L540 360 L610 420"/><path d="M900 120 L830 250 L880 310 L800 430"/><path d="M1060 520 L940 540 L900 620 L780 650"/></g></svg>
  <img class="house" src="${IMG.house}" alt="Convengers Bahay Build — three-storey house rendering">
  <div class="left">
    <img class="wordmark rise" src="${IMG.wordmark}" alt="Convengers — Construction Multiverse (official logo)">
    <h1 class="rise d1"><b class="t1">Convengers</b><br><span>Bahay Build</span></h1>
    <div class="sub1 rise d2">Integrated Monthly Project<br>&amp; Production Alignment</div>
    <div class="sub2 rise d3">Two Workstreams. One Vision. One Successful Delivery.</div>
  </div>
  <div class="info rise d4">
    <div><small>Reporting month</small><b class="y">${esc(monthLabel(r.info.month))}</b></div>
    <div><small>Reporting period</small><b>${esc(periodText())}</b></div>
    <div><small>Presentation date</small><b>${r.info.presentationDate ? esc(fmtD(r.info.presentationDate, true)) : '<span class="ph" style="font-size:24px">[Set date]</span>'}</b></div>
    <div><small>Prepared by</small><b>${val(r.info.preparedBy, 'Project Manager')}</b></div>
  </div>
  <div class="badge3">Construction <b>·</b> Production <b>·</b> Integration<br>Monthly stakeholder alignment</div>
  <img class="emblem" src="${IMG.emblem}" alt="Convengers emblem">
  <div class="band"></div></div>${pencil('info')}`;
}

function constructionCounts() {
  const c = R().construction;
  const ms = c.milestones.filter(passBasis);
  return {
    msDone: ms.filter((m) => m.status === 'completed').length, msTotal: ms.length,
    ongoing: c.ongoing.filter(passBasis).length, pending: c.pending.filter(passBasis).length,
    critical: c.concerns.filter((x) => isOpen(x.status) && /high|critical/i.test(x.severity || '')).length,
    concerns: c.concerns.filter((x) => isOpen(x.status)).length,
  };
}
function productionCounts() {
  const eps = R().production.episodes;
  const st = eps.map(epStage);
  const A = asOf();
  const P = R().calendar.filter((e) => e.layer === 'P');
  return {
    total: eps.length,
    reported: st.filter((s) => s !== 'notreported').length,
    delivered: st.filter((s) => s === 'delivered').length,
    dev: st.filter((s) => s === 'dev').length,
    ready: st.filter((s) => s === 'ready').length,
    shotEps: st.filter((s) => ['shot', 'post', 'delivered'].includes(s)).length,
    shootsDone: P.filter((e) => /shoot/i.test(e.type) && e.status === 'completed').length,
    upcoming: P.filter((e) => e.start >= A && diffDays(A, e.start) <= 45 && e.status !== 'completed').length,
  };
}
const kpiVal = (n, reportedAny) => (reportedAny ? n : '—');

function s2() {
  const r = R(), c = r.construction, p = r.production, cc = constructionCounts(), pc = productionCounts();
  const hasProg = c.progressActual !== '' && c.progressActual != null;
  const progress = hasProg
    ? `<div style="margin-top:4px"><div class="phase" style="margin-bottom:6px"><b>Actual progress</b><span style="font-family:var(--f-display);font-size:32px;color:var(--yellow)">${esc(c.progressActual)}%</span>${c.progressPlanned !== '' ? ` <span style="color:var(--muted)">vs ${esc(c.progressPlanned)}% planned</span>` : ''}${c.progressAsOf ? ` <span class="basis Actual">as of ${esc(fmtD(c.progressAsOf, true))}</span>` : ''}</div>
       <div class="pbar split"><i class="a" style="width:${Math.min(100, +c.progressActual || 0)}%"></i>${c.progressPlanned !== '' ? `<span class="pl" style="left:${Math.min(100, +c.progressPlanned || 0)}%"></span>` : ''}</div></div>`
    : `<div class="empty" style="padding:10px 14px;font-size:18px"><b style="font-size:16px">Overall progress %</b>Not shown until the PM enters the actual figure — progress is never estimated by this deck.</div>`;
  const strip = p.episodes.slice().sort((a, b) => a.n - b.n).map((e) => { const s = STAGES[epStage(e)]; return `<span style="background:${s.color};color:${s.fg}" title="${esc(epLabel(e))}: ${esc(s.label)}">${e.n}</span>`; }).join('');
  const baselineCount = countBaseline();
  return `${head(1, 'Executive project overview', 'The <em>Bigger</em> Picture')}
  <div class="sbody">
   <div class="dash2">
    <div class="panel C wspanel rise d1" data-go="3" role="button" tabindex="0">
      <div class="wshead"><div class="icn">${ICON.crane}</div><div class="big"><small>Workstream 01</small>Construction</div><div class="go">${healthChip(c.status, true)}<span class="golink">Open report →</span></div></div>
      <div class="phase"><b>Current phase</b>${val(c.phase, 'Current construction phase')}</div>
      <div class="kpis" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px">
        <div class="kpi C"><div class="v">${cc.msDone}<small>/${cc.msTotal}</small></div><div class="l">Milestones done</div><div class="s">Per milestone register</div></div>
        <div class="kpi C"><div class="v">${cc.ongoing}</div><div class="l">Ongoing</div><div class="s">Activities reported</div></div>
        <div class="kpi C"><div class="v">${cc.pending}</div><div class="l">Pending</div><div class="s">Approvals / items</div></div>
        <div class="kpi"><div class="v" style="color:${cc.critical ? 'var(--red)' : 'var(--text)'}">${cc.critical}</div><div class="l">Critical concerns</div><div class="s">${cc.concerns} open in total</div></div>
      </div>
      ${progress}
      <div class="scroll" data-minzoom=".67" style="margin-top:14px"><div class="exsum" style="font-size:20px">${val(c.summary, 'Construction status summary')}</div></div>
    </div>
    <div class="panel P wspanel rise d2" data-go="6" role="button" tabindex="0">
      <div class="wshead"><div class="icn">${ICON.clap}</div><div class="big"><small>Workstream 02</small>Production</div><div class="go">${healthChip(p.status, true)}<span class="golink">Open report →</span></div></div>
      <div class="phase"><b>Series format</b>24 episodes · Ep 1 &amp; 24 standalone · Ep 2–23: 1:30 educational + 1:30 film</div>
      <div class="kpis" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px">
        <div class="kpi P"><div class="v">${kpiVal(pc.delivered, pc.reported)}</div><div class="l">Episodes completed</div><div class="s">Delivered</div></div>
        <div class="kpi P"><div class="v">${kpiVal(pc.dev, pc.reported)}</div><div class="l">In development</div><div class="s">Script / storyboard</div></div>
        <div class="kpi P"><div class="v">${kpiVal(pc.ready, pc.reported)}</div><div class="l">Ready to shoot</div><div class="s">Approved + cast + location</div></div>
        <div class="kpi"><div class="v">${pc.shootsDone}</div><div class="l">Shoots completed</div><div class="s">On record · ${pc.upcoming} upcoming (45 days)</div></div>
      </div>
      <div class="phase" style="margin-bottom:6px"><b>Episode tracker</b>${pc.reported ? `${pc.reported} of ${pc.total} episodes reported` : `<span class="ph">No episode stages reported yet</span>`}</div>
      <div class="epstrip">${strip}</div>
      <div class="scroll" data-minzoom=".67" style="margin-top:14px"><div class="exsum" style="font-size:20px">${val(p.summary, 'Production status summary')}</div></div>
    </div>
   </div>
   <div class="healthbar rise d3">
    <div class="panel" style="padding:16px 18px"><div class="ptitle" style="font-size:22px;margin-bottom:10px">Overall project health ${healthChip(r.overall.health)}</div>
      <div class="hlegend">${['green', 'yellow', 'red', 'gray'].map((h) => `<div class="hcell ${h} ${r.overall.health === h ? 'on' : ''}"><div class="dot"></div><b>${HEALTH[h].label}</b><small>${{ green: 'Green', yellow: 'Yellow', red: 'Red', gray: 'Gray' }[h]}</small></div>`).join('')}</div></div>
    <div class="panel" style="padding:16px 22px"><div class="ptitle" style="font-size:22px;margin-bottom:8px">Executive summary</div>
      <div class="exsum" style="font-size:20px;line-height:1.38">${val(r.overall.summary, 'Two to three sentences on the current condition of the project — written by the PM')}</div>
      ${r.info.note ? `<div class="integrity" style="text-transform:none;letter-spacing:.02em"><b style="color:var(--yellow);text-transform:uppercase;letter-spacing:.08em">Sources</b> ${esc(r.info.note)}</div>` : ''}
      ${baselineCount ? `<div class="integrity"><span class="src">Tracker baseline</span> ${baselineCount} items were imported from the ${esc(r.meta.baseline || 'Master Project Tracker')} — verify before presenting.</div>` : ''}
    </div>
   </div>
  </div>${pencil('overview')}${foot(1)}`;
}
function countBaseline() {
  const r = R(); let n = 0;
  const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { if (o.src) n++; Object.values(o).forEach((v) => { if (v && typeof v === 'object') walk(v); }); } };
  walk([r.construction, r.production.episodes, r.calendar, r.integration, r.risks]);
  return n;
}

function s3() {
  const con = ['Architectural & engineering coordination', 'Construction drawings & approvals', 'Procurement & materials', 'Site activities', 'Construction milestones', 'Quality control', 'Inspections & completion'];
  const pro = ['Episode development', 'Educational content alignment', 'Script & storyboard coordination', 'Cast & crew scheduling', 'Shooting preparation', 'Production execution', 'Post-production & content delivery'];
  const orb = [['Schedule alignment', 'left:50%;top:-10px;transform:translateX(-50%)'], ['Accountability', 'left:-6px;top:50%;transform:translate(0,-50%)'], ['Communication', 'right:-6px;top:50%;transform:translate(0,-50%)'], ['Timely decisions', 'left:50%;bottom:-10px;transform:translateX(-50%)']];
  return `${head(2, 'Two-workstream management framework', 'One Project. <em>Two</em> <em class="P">Workstreams.</em>')}
  <div class="sbody">
   <div class="fw">
    <div class="fwcol C rise d1" data-go="3" role="button" tabindex="0"><h3>Construction</h3><div class="sub">Building the house · site &amp; engineering</div>
      <div class="fwlist">${con.map((t, i) => `<div class="fwitem"><span class="n">${i + 1}</span>${esc(t)}</div>`).join('')}</div></div>
    <div class="fwhub rise d2">
      <svg class="links" viewBox="0 0 520 700" preserveAspectRatio="none" aria-hidden="true">
        <path class="dash" d="M0 200 C 120 200, 130 350, 260 350" stroke="#f2c94c" stroke-width="3" fill="none"/>
        <path class="dash" d="M0 500 C 120 500, 130 350, 260 350" stroke="#f2c94c" stroke-width="3" fill="none"/>
        <path class="dash" d="M520 200 C 400 200, 390 350, 260 350" stroke="#c266ff" stroke-width="3" fill="none"/>
        <path class="dash" d="M520 500 C 400 500, 390 350, 260 350" stroke="#c266ff" stroke-width="3" fill="none"/>
      </svg>
      <div class="hubcol"><div class="hub"><div><img src="${IMG.emblem}" alt=""><b>Project<br>Manager</b><small>Central coordination</small></div></div>
        <div class="orbits">${orb.map(([t]) => `<span class="orbit">${esc(t)}</span>`).join('')}</div></div>
    </div>
    <div class="fwcol P rise d3" data-go="6" role="button" tabindex="0"><h3>Production</h3><div class="sub">Telling the story · series &amp; education</div>
      <div class="fwlist">${pro.map((t, i) => `<div class="fwitem"><span class="n">${i + 1}</span>${esc(t)}</div>`).join('')}</div></div>
   </div>
   <p class="fwnote rise d4">The <b>Project Manager</b> oversees both workstreams as one project — keeping construction and shooting schedules <b>aligned</b>, owners <b>accountable</b>, every team <b>informed</b>, and stakeholder <b>decisions made on time</b>.</p>
  </div>${foot(2)}`;
}

function milestoneTimeline(ms) {
  const list = ms.filter(passBasis).filter((m) => m.start).slice().sort((a, b) => a.start.localeCompare(b.start));
  if (!list.length) return emptyBox('No milestones recorded', ['Previous / completed milestones', 'Current milestone', 'Upcoming and critical milestone dates']);
  const A = asOf();
  const explicitCur = list.find((m) => m.status === 'current');
  const cur = explicitCur || list.find((m) => m.status !== 'completed');
  const n = list.length, pos = (i) => (n === 1 ? 50 : 3 + (i * 94) / (n - 1));
  let lastDone = -1; list.forEach((m, i) => { if (m.status === 'completed') lastDone = i; });
  // today marker between nodes, by date
  let ti = list.findIndex((m) => m.start > A);
  let todayPos = null;
  if (ti === -1) todayPos = 98.5; else if (ti === 0) todayPos = 1;
  else { const a = list[ti - 1], b = list[ti]; const f = Math.max(0, Math.min(1, diffDays(a.start, A) / Math.max(1, diffDays(a.start, b.start)))); todayPos = pos(ti - 1) + f * (pos(ti) - pos(ti - 1)); }
  const color = (m) => {
    const passed = (m.end || m.start) < A && m.status !== 'completed';
    if (m.status === 'completed') return 'var(--green)';
    if (m.status === 'delayed' || passed) return 'var(--red)';
    if (m === cur) return 'var(--yellow)';
    return '#c7cbd6';
  };
  return `<div class="timeline">
    <div class="tl-line"></div>${lastDone >= 0 ? `<div class="tl-done" style="width:${pos(lastDone)}%"></div>` : ''}
    <div class="tl-today" style="left:${todayPos}%"><span>TODAY</span></div>
    ${list.map((m, i) => {
      const passed = (m.end || m.start) < A && m.status !== 'completed';
      const cls = (m.status === 'completed' ? 'done' : m === cur ? 'current' : 'upcoming') + (m.critical ? ' crit' : '') + (i % 2 ? ' dn' : ' up');
      return `<div class="tl-node ${cls}" style="left:${pos(i)}%;color:${color(m)}" data-open="milestone:${esc(m.id)}" title="${esc(m.label)}"><div class="dot"></div>
        <div class="tl-lab"><b>${esc(fmtRange(m.start, m.end).replace(/, \d{4}/g, ''))}</b>${esc(m.label.length > 46 ? m.label.slice(0, 44) + '…' : m.label)}${passed ? '<br><span style="color:var(--red);font-family:var(--f-cond);font-weight:800;letter-spacing:.06em">CONFIRM STATUS</span>' : ''}</div></div>`;
    }).join('')}
  </div>`;
}

function s4() {
  const c = R().construction;
  const accIcon = (it) => ({ 'Approved drawing / document': ICON.doc, 'Completed inspection': ICON.search, Procurement: ICON.truck, 'Site development': ICON.pin }[it.cat] || ICON.check);
  const ongIcon = (it) => ({ 'Engineering coordination': ICON.ruler, 'Design finalization': ICON.doc, 'Procurement & deliveries': ICON.truck, 'Contractor activity': ICON.hard }[it.cat] || ICON.gear);
  const penIcon = (it) => ({ 'Pending approval': ICON.doc, 'Outstanding drawing': ICON.ruler, 'Pending procurement': ICON.truck, 'Required decision': ICON.flag }[it.cat] || ICON.clock);
  const concerns = c.concerns.filter(passBasis);
  return `${head(3, 'Construction workstream · monthly update', 'Building <em>Progress</em> Report')}
  <div class="sbody" style="gap:16px">
   <div class="g3 rise d1" style="flex:1;min-height:250px">
    <div class="panel C"><div class="ptitle"><span class="tag">A</span>Monthly accomplishments<span class="cnt">${c.accomplishments.filter(passBasis).length}</span></div>
      <div class="scroll" data-minzoom=".67">${listRows(c.accomplishments, accIcon, emptyBox('No accomplishments entered for ' + monthLabel(R_month()), ['Completed construction activities', 'Approved drawings & documents', 'Completed inspections', 'Procurement accomplishments', 'Important site developments'], true))}</div>${pencil('construction')}</div>
    <div class="panel C"><div class="ptitle"><span class="tag">B</span>Ongoing activities<span class="cnt">${c.ongoing.filter(passBasis).length}</span></div>
      <div class="scroll" data-minzoom=".67">${listRows(c.ongoing, ongIcon, emptyBox('No ongoing activities entered', ['Current construction activities', 'Engineering coordination', 'Design finalization', 'Procurement & deliveries', 'Contractor activities'], true))}</div>${pencil('construction')}</div>
    <div class="panel C"><div class="ptitle"><span class="tag">C</span>Pending activities<span class="cnt">${c.pending.filter(passBasis).length}</span></div>
      <div class="scroll" data-minzoom=".67">${listRows(c.pending, penIcon, emptyBox('No pending items entered', ['Pending approvals', 'Outstanding drawings', 'Pending procurement', 'Required decisions', 'Activities awaiting coordination'], true))}</div>${pencil('construction')}</div>
   </div>
   <div class="panel C rise d2" style="flex:none;padding-bottom:8px"><div class="ptitle"><span class="tag">D</span>Construction milestone tracker
      <div class="tl-legend"><span><i style="background:var(--green)"></i>Completed</span><span><i style="background:var(--yellow)"></i>Current</span><span><i style="background:#090619;box-shadow:0 0 0 2px #c7cbd6"></i>Upcoming</span><span><i style="background:var(--red)"></i>Delayed / confirm</span><span style="color:var(--red)">▼ Critical date</span></div></div>
      ${milestoneTimeline(c.milestones)}${pencil('milestones')}</div>
   <div class="panel C rise d3" style="flex:.5;min-height:150px"><div class="ptitle"><span class="tag">E</span>Construction concerns<span class="cnt">${concerns.filter((x) => isOpen(x.status)).length} open</span></div>
      <div class="scroll" data-minzoom=".67">${concerns.length ? `<table class="t"><tr><th></th><th>Identified issue</th><th>Impact on the project</th><th>Responsible</th><th>Required action</th><th>Target</th><th>Status</th></tr>
        ${concerns.map((x) => `<tr><td class="strip"><i style="background:${sevColor(x.severity)}"></i></td><td><b>${esc(x.issue)}</b> ${srcTag(x.src)}</td><td>${val(x.impact, 'Impact')}</td><td>${val(x.owner, 'Assign')}</td><td>${val(x.action, 'Action')}</td><td>${x.target ? esc(fmtD(x.target, true)) : ph('Date')}</td><td><span class="sev ${cap(x.severity)}">${esc(cap(x.severity))}</span><br><span style="font-family:var(--f-cond);font-size:16px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)">${esc(x.status || 'Open')}</span></td></tr>`).join('')}</table>`
        : emptyBox('No construction concerns logged for this period', null)}</div>${pencil('concerns')}</div>
  </div>${foot(3)}`;
}

function weekRanges(ym) {
  const [s, e] = monthBounds(ym);
  return [[s, addDays(s, 6)], [addDays(s, 7), addDays(s, 13)], [addDays(s, 14), addDays(s, 20)], [addDays(s, 21), e]];
}
function s5() {
  const c = R().construction, nm = nextMonth(), A = asOf();
  const wr = weekRanges(nm);
  const items = c.lookahead.filter(passBasis);
  const cdList = c.milestones.filter((m) => m.status !== 'completed' && m.start && m.start >= A).sort((a, b) => a.start.localeCompare(b.start));
  const crit = cdList.filter((m) => m.critical);
  const pick = (crit.length >= 3 ? crit : crit.concat(cdList.filter((m) => !m.critical))).slice(0, 4).sort((a, b) => a.start.localeCompare(b.start));
  const shootCount = items.filter((l) => l.affectsShoot).length;
  return `${head(4, 'Construction look-ahead · ' + monthLabel(nm), "What's <em>Next</em> in Construction?")}
  <div class="sbody" style="gap:16px">
   <div class="countdown rise d1">${pick.length ? pick.map((m) => `<div class="cd ${m.critical ? 'crit' : ''}" data-open="milestone:${esc(m.id)}" style="cursor:pointer"><div class="d">D-${diffDays(A, m.start)}<small>days to go</small></div><div class="lbl"><b>${esc(fmtRange(m.start, m.end))} ${m.critical ? '· critical' : ''}</b>${esc(m.label)} ${basisTag(m.basis)}</div></div>`).join('')
      : `<div class="cd"><div class="lbl">${ph('No upcoming milestones with dates — add them in the milestone register')}</div></div>`}</div>
   <div style="display:flex;align-items:center;gap:14px;flex:none" class="rise d2"><span class="flag" style="margin:0">${ICON.cam.replace('<svg', '<svg width="16" height="16"')} May affect production shooting</span><span style="font-family:var(--f-cond);font-size:18px;letter-spacing:.06em;color:var(--muted);text-transform:uppercase">${shootCount} activit${shootCount === 1 ? 'y' : 'ies'} flagged · every activity shows its basis — confirm owners &amp; approvals</span></div>
   <div class="weeks rise d3">${wr.map(([s, e], i) => {
      const wk = items.filter((l) => +l.week === i + 1);
      return `<div class="week"><h4>Week ${i + 1}<small>${esc(fmtD(s))} – ${esc(fmtD(e))}</small></h4><div class="scroll" data-minzoom=".8">${wk.length ? wk.map((l) => `<div class="act ${l.affectsShoot ? 'shoot' : ''}" data-open="look:${esc(l.id)}">
          <h5>${esc(l.activity)}</h5>
          <div class="k"><b>Target</b>${val(l.schedule, 'Schedule')}</div>
          <div class="k"><b>Owner</b>${val(l.owner, 'Assign')}</div>
          ${l.deps ? `<div class="k"><b>Depends on</b>${esc(l.deps)}</div>` : ''}
          ${l.approvals ? `<div class="k"><b>Approvals</b>${esc(l.approvals)}</div>` : ''}
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center"><span class="chip gray" style="font-size:15px;padding:0 9px">${esc(l.status || 'Planned')}</span>${basisTag(l.basis)}${srcTag(l.src)}</div>
          ${l.affectsShoot ? `<div class="flag">${ICON.cam.replace('<svg', '<svg width="14" height="14"')} Affects shooting</div>` : ''}</div>`).join('') : `<div class="empty" style="font-size:17px">No activities entered for this week.</div>`}</div></div>`;
    }).join('')}</div>
  </div>${pencil('lookahead')}${foot(4)}`;
}

/* ---------- MEP design alignment ---------- */
const DISC = { P: { label: 'Plumbing', color: '#3d8bff' }, M: { label: 'Mechanical', color: '#22c3d6' }, E: { label: 'Electrical', color: '#ffb020' } };
const MEPSTAT = { 'For alignment': 'yellow', 'For approval': 'orange', 'Revise drawing': 'red', Aligned: 'green', 'On hold': 'gray' };
let MEP = null;
// Drawing sheets embedded by build.mjs from src/mep/ (kept out of the repository); null when not embedded.
function mepData() {
  if (MEP === null) { try { MEP = JSON.parse($('#deck-mep').textContent) || false; } catch (e) { MEP = false; } }
  return MEP || { sets: [], sheets: [] };
}
const mepSheets = () => mepData().sheets || [];
const mepShown = () => mepSheets().filter((x) => UI.mepDisc === 'all' || x.disc === UI.mepDisc);
const mepDisc = (d) => DISC[d] || { label: 'MEP', color: '#9597b3' };
const mepStatChip = (st) => `<span class="chip ${MEPSTAT[st || 'For alignment'] || 'gray'}">${esc(st || 'For alignment')}</span>`;
function mepRefSheets(ref) {
  const r = String(ref || '').toUpperCase();
  return mepSheets().filter((x) => new RegExp('(^|[^A-Z0-9])' + x.code.toUpperCase().replace(/[-]/g, '\\-') + '(?![0-9])').test(r));
}
function sMep() {
  const c = R().construction, all = c.mepItems || [], f = UI.mepDisc;
  const sheets = mepSheets(), shown = mepShown();
  const cur = shown.find((x) => x.id === UI.mepSheet) || shown.find((x) => x.floors && x.floors !== 'All') || shown[0];
  const its = all.filter((x) => f === 'all' || x.disc === f);
  const sets = mepData().sets || [];
  const set = cur && sets.find((x) => x.disc === cur.disc);
  const cnt = (st) => its.filter((x) => (x.status || 'For alignment') === st).length;
  return `${head(5, 'Design meeting · MEP placement vs. architectural plans', 'Where Do the <em>Systems</em> Go?')}
  <div class="sbody"><div class="mepwrap">
   <div class="panel C mepview rise d1">
    <div class="ptitle">${ICON.ruler}MEP drawing set<span class="cnt">${sheets.length} sheets · ${all.length} placement items</span></div>
    <div class="fpills">${['all', 'P', 'M', 'E'].map((k) => `<button class="fpill ${f === k ? 'on' : ''}" data-mepd="${k}"><span class="d" style="background:${k === 'all' ? '#fff' : DISC[k].color}"></span>${k === 'all' ? 'All' : DISC[k].label} · ${k === 'all' ? all.length : all.filter((x) => x.disc === k).length}</button>`).join('')}</div>
    ${cur ? `<div class="mepmain" data-mepzoom="${esc(cur.id)}" role="button" tabindex="0" title="Open ${esc(cur.code)} full screen"><img data-mepimg="${esc(cur.id)}" alt="${esc(cur.code + ' · ' + cur.title)}"><span class="mephint">⤢ Click to enlarge · zoom &amp; pan</span></div>
    <div class="mepcap"><span class="mepcode" style="background:${mepDisc(cur.disc).color}">${esc(cur.code)}</span><b>${esc(cur.title)}</b><span class="fl">${esc(cur.floors || '')}</span>${set ? `<small title="${esc(set.by || '')}">${esc(set.name)} · ${esc(set.issued || '')}</small>` : ''}</div>
    <div class="mepthumbs">${shown.map((x) => `<button class="${x.id === cur.id ? 'on' : ''}" data-mepsheet="${esc(x.id)}" title="${esc(x.code + ' · ' + x.title)}"><img data-mepimg="${esc(x.id)}" data-thumb="1" alt=""><span style="border-color:${mepDisc(x.disc).color}">${esc(x.code)}</span></button>`).join('')}</div>`
    : `<div class="empty" style="flex:1"><b>Drawing sheets are not embedded in this copy</b>The signed MEP drawings are kept out of the public repository. Put the sheet images and <code>manifest.json</code> in <code>presentation/src/mep/</code> and rebuild, or open the copy that includes them. The alignment items on the right still work without them.</div>`}
   </div>
   <div class="mepside rise d2">
    <div class="panel C mepmeet"><div class="ptitle">${ICON.users}Design alignment meeting</div>
      <div class="mepmk"><div><b>Meeting date</b>${c.mepMeeting ? esc(fmtD(c.mepMeeting, true)) : ph('Set date')}</div><div><b>Attendees</b>${val(c.mepAttendees, 'List attendees')}</div></div>
      <div class="mepagenda">Agree the <b>placement and locations</b> of mechanical, plumbing and electrical fixtures &amp; equipment <b>against the architectural plans</b>.</div>
      <div class="mepsets">${sets.length ? sets.map((x) => { const codes = sheets.filter((y) => y.disc === x.disc && !/^3D/.test(y.code)).map((y) => y.code); return `<div title="${esc(x.scope || '')}"><i style="background:${mepDisc(x.disc).color}"></i><b>${esc(x.name)}</b><span>${esc(codes.length > 1 ? codes[0] + ' – ' + codes[codes.length - 1] : codes.join(''))} · ${esc(x.issued || '')}</span></div>`; }).join('') : ''}</div>${pencil('mep')}</div>
    <div class="panel C mepitems"><div class="ptitle">${ICON.pin}Placement items for alignment<span class="cnt">${its.length}</span></div>
      <div class="mepstat">${Object.keys(MEPSTAT).map((st) => (cnt(st) ? `<span class="chip ${MEPSTAT[st]}">${cnt(st)} ${esc(st)}</span>` : '')).join('')}</div>
      <div class="scroll" data-minzoom=".8">${its.length ? its.map((x) => `<div class="meprow" data-open="mep:${esc(x.id)}" role="button" tabindex="0">
        <span class="mepcode" style="background:${mepDisc(x.disc).color}">${esc(x.disc || '?')}</span>
        <div><h5>${esc(x.item || '(untitled)')}</h5><div class="k">${val(x.location, 'Room / floor')}${x.ref ? ' · ' + esc(x.ref) : ''}</div>${x.align ? `<div class="q">${esc(x.align)}</div>` : ''}${x.decision ? `<div class="dec"><b>Agreed</b> ${esc(x.decision)}</div>` : ''}</div>
        ${mepStatChip(x.status)}</div>`).join('') : `<div class="empty"><b>No placement items entered${f !== 'all' ? ' for ' + esc(DISC[f].label.toLowerCase()) : ''}</b>Add the fixtures and equipment to align with the architectural plans in <b>Edit data → MEP alignment</b>.</div>`}</div>${pencil('mep')}</div>
   </div>
  </div></div>${foot(5)}`;
}

/* full-screen sheet viewer (zoom & pan) */
const LB = { id: null, z: 1, x: 0, y: 0, fit: 1, drag: null };
function openSheet(id) {
  const sh = mepSheets().find((x) => x.id === id); if (!sh) return;
  closeModal();
  LB.id = id;
  const box = $('#mepbox');
  box.innerHTML = `<div class="lbbar"><span class="mepcode" style="background:${mepDisc(sh.disc).color}">${esc(sh.code)}</span><b>${esc(sh.title)}</b><span class="fl">${esc(sh.floors || '')}</span><span class="sp"></span>
    <button class="tbtn" data-lb="prev" title="Previous sheet (←)">‹ Prev</button><button class="tbtn" data-lb="next" title="Next sheet (→)">Next ›</button>
    <button class="tbtn" data-lb="out" title="Zoom out (−)">−</button><button class="tbtn" data-lb="fit" title="Fit (0)">Fit</button><button class="tbtn" data-lb="in" title="Zoom in (+)">+</button><button class="tbtn primary" data-lb="close" title="Close (Esc)">✕ Close</button></div>
    <div class="lbarea"><img alt="${esc(sh.code)}" draggable="false"></div><div class="lbhint">Scroll or + / − to zoom · drag to pan · double-click to zoom in · ← → other sheets · Esc to close</div>`;
  const img = $('.lbarea img', box);
  img.onload = lbFit;
  img.src = sh.src;
  box.classList.add('show');
}
function closeSheet() { const b = $('#mepbox'); b.classList.remove('show'); b.innerHTML = ''; LB.id = null; }
function lbApply() { const img = $('#mepbox .lbarea img'); if (img) img.style.transform = `translate(${LB.x}px,${LB.y}px) scale(${LB.z})`; }
function lbFit() {
  const a = $('#mepbox .lbarea'), img = $('#mepbox .lbarea img');
  if (!a || !img || !img.naturalWidth) return;
  LB.fit = Math.min(a.clientWidth / img.naturalWidth, a.clientHeight / img.naturalHeight);
  LB.z = LB.fit; LB.x = (a.clientWidth - img.naturalWidth * LB.z) / 2; LB.y = (a.clientHeight - img.naturalHeight * LB.z) / 2;
  lbApply();
}
function lbZoom(f, cx, cy) {
  const a = $('#mepbox .lbarea'); if (!a) return;
  if (cx == null) { cx = a.clientWidth / 2; cy = a.clientHeight / 2; }
  const nz = Math.max(LB.fit * 0.8, Math.min(Math.max(LB.fit * 2, 1.6), LB.z * f));
  const k = nz / LB.z;
  LB.x = cx - (cx - LB.x) * k; LB.y = cy - (cy - LB.y) * k; LB.z = nz;
  lbApply();
}
function lbStep(d) {
  const list = mepShown().length ? mepShown() : mepSheets();
  const i = list.findIndex((x) => x.id === LB.id);
  const n = list[(i + d + list.length) % list.length];
  if (!n) return;
  UI.mepSheet = n.id; openSheet(n.id);
  if (SLIDES[UI.slide].id === 'smep') renderSlide(UI.slide);
}

function stepBars(eps, keys) {
  return keys.map((k) => {
    const def = STEPS.find((s) => s.k === k);
    const app = eps.filter((e) => !def.only || def.only === e.kind);
    const cnt = { done: 0, progress: 0, issue: 0, pending: 0, '': 0 };
    app.forEach((e) => { const v = (e.steps || {})[k] || ''; if (v !== 'na') cnt[v in cnt ? v : ''] += 1; });
    const tot = app.length || 1;
    const rep = tot - cnt[''];
    return `<div class="stepbar"><div class="h">${esc(def.label)}<span>${rep ? `${cnt.done}/${app.length} done${cnt.issue ? ' · ' + cnt.issue + ' issue' : ''}` : 'not reported'}</span></div>
      <div class="sbar">${['done', 'progress', 'issue', 'pending', ''].map((v) => (cnt[v] ? `<i style="width:${(cnt[v] / tot) * 100}%;background:${STEP_COLORS[v]}" title="${esc(STEP_VALS[v])}: ${cnt[v]}"></i>` : '')).join('')}</div></div>`;
  }).join('');
}
const epCount = (arr) => arr.reduce((n, e) => n + Math.max(1, String(e.episode || '').split(',').filter((x) => x.trim()).length), 0);
function execCounts() {
  const r = R(), A = asOf();
  const P = r.calendar.filter((e) => e.layer === 'P' && /shoot/i.test(e.type) && passBasis(e));
  const [ms, me] = monthBounds(R_month());
  return {
    completed: P.filter((e) => e.status === 'completed' && overlaps(e.start, e.end, ms, me)),
    ongoing: P.filter((e) => e.status !== 'completed' && overlaps(e.start, e.end, A, A)),
    upcoming: P.filter((e) => e.status !== 'completed' && e.start > A),
    resched: P.filter((e) => e.resched),
  };
}
function s6() {
  const p = R().production, eps = p.episodes.slice().sort((a, b) => a.n - b.n);
  const ex = execCounts();
  const stageCounts = {};
  eps.forEach((e) => { const s = epStage(e); stageCounts[s] = (stageCounts[s] || 0) + 1; });
  const filt = UI.epFilter;
  return `${head(6, 'Production workstream · monthly update', 'Behind the Scenes of <em class="P">Convengers</em>')}
  <div class="sbody">
   <div class="prod">
    <div class="quad rise d1">
      <div class="panel P"><div class="ptitle"><span class="tag">A</span>Episode development</div><div class="scroll">${stepBars(eps, ['script', 'approval', 'edu', 'board'])}</div>${pencil('episodes')}</div>
      <div class="panel P"><div class="ptitle"><span class="tag">B</span>Production preparation</div><div class="scroll"><div class="prepl">${p.prep.map((x) => `<div><span>${esc(x.area)}<small>${x.note ? esc(x.note) : '<span class="ph">No note</span>'}</small></span>${healthChip(x.status)}</div>`).join('')}</div></div>${pencil('prodprep')}</div>
      <div class="panel P"><div class="ptitle"><span class="tag">C</span>Production execution</div>
        <div class="exec4">
          <button data-open="exec:completed"><div class="v" style="color:var(--green)">${epCount(ex.completed)}</div><div class="l">Completed (${esc(MON3[+R_month().slice(5) - 1])})</div></button>
          <button data-open="exec:ongoing"><div class="v" style="color:var(--blue)">${epCount(ex.ongoing)}</div><div class="l">Ongoing</div></button>
          <button data-open="exec:upcoming"><div class="v" style="color:var(--yellow-s)">${epCount(ex.upcoming)}</div><div class="l">Upcoming</div></button>
          <button data-open="exec:resched"><div class="v" style="color:var(--orange)">${epCount(ex.resched)}</div><div class="l">Rescheduled</div></button>
        </div>${pencil('calendar')}</div>
      <div class="panel P"><div class="ptitle"><span class="tag">D</span>Post-production</div><div class="scroll">${stepBars(eps, ['edit', 'review', 'revise', 'final', 'delivered'])}</div>${pencil('episodes')}</div>
    </div>
    <div class="panel P eptrack rise d2"><div class="ptitle">${ICON.film}Episode status tracker<span class="cnt">${eps.length} episodes</span></div>
      <div class="fpills" style="margin-bottom:12px">${[['all', 'All', '#fff']].concat(Object.entries(STAGES).filter(([k]) => stageCounts[k]).map(([k, s]) => [k, s.label + ' · ' + stageCounts[k], s.color])).map(([k, l, c]) => `<button class="fpill ${filt === k ? 'on' : ''}" data-epf="${k}"><span class="d" style="background:${c}"></span>${esc(l)}</button>`).join('')}</div>
      <div class="epgrid">${eps.map((e) => {
        const s = epStage(e), S = STAGES[s];
        const segs = e.kind === 'standalone' ? [(e.steps || {}).shoot] : [(e.steps || {}).shootEdu, (e.steps || {}).shootFilm];
        return `<div class="ep ${epIssue(e) ? 'iss' : ''} ${filt !== 'all' && filt !== s ? 'dim' : ''}" data-open="ep:${esc(e.id)}" style="border-color:${s === 'notreported' ? '#272249' : S.color}">
          <div class="no" style="color:${s === 'notreported' ? '#c7cbd6' : S.color}">${pad(e.n)}</div><span class="kind">${e.kind === 'standalone' ? 'STANDALONE' : 'EDU + FILM'}</span>
          <div class="stg" style="color:${s === 'notreported' ? '#888aa8' : '#fff'}">${esc(S.label)}</div>
          <div class="segs">${segs.map((v) => `<i style="background:${STEP_COLORS[v || ''] || '#262147'}"></i>`).join('')}</div></div>`;
      }).join('')}</div>
      <div class="structure">
        <div style="flex:1.4"><b>Episode structure · Ep 2–23 (3:00)</b><div class="segbar"><span class="e">Educational 1:30</span><span class="f">Film / story 1:30</span></div></div>
        <div style="flex:1"><b>Ep 1 &amp; 24</b>Standalone episodes</div>
        ${p.broll ? `<div style="flex:1.2;cursor:pointer" data-open="broll"><b>Supporting footage</b>${esc(p.broll.title)} · ${esc(fmtD(p.broll.date, true))} ${basisTag(p.broll.basis)}</div>` : ''}
      </div>
    </div>
   </div>
  </div>${foot(6)}`;
}

/* ---------- calendars ---------- */
function eventsOn(day, layer, statuses) {
  return R().calendar.filter((e) => e.layer === layer && e.start && overlaps(e.start, e.end, day, day) && passBasis(e) && (!statuses || statuses.includes(e.status)));
}
function linkedPairs(events) {
  const pairs = [];
  const P = events.filter((e) => e.layer === 'P'), C = events.filter((e) => e.layer === 'C');
  P.forEach((p) => {
    if (p.link) { const c = C.find((x) => x.id === p.link); if (c) pairs.push([c, p, 'explicit']); return; }
    if (!/educational/i.test(p.type)) return;
    C.forEach((c) => { if (['Milestone', 'Concrete pour', 'Inspection'].includes(c.type) && (!c.end || diffDays(c.start, c.end) <= 2) && overlaps(p.start, p.end, c.start, c.end)) pairs.push([c, p, 'same-day']); });
  });
  return pairs;
}
function calendarHTML(key, ym, opts) {
  const [ms, me] = monthBounds(ym);
  const first = parseIso(ms);
  const start = addDays(ms, -((first.getDay() + 6) % 7)); // Monday first
  const days = [];
  for (let d = start; d <= me || days.length % 7; d = addDays(d, 1)) days.push(d);
  const rows = days.length / 7;
  const A = asOf();
  const linked = new Set();
  if (opts.dual) linkedPairs(R().calendar).forEach(([c, p]) => { linked.add(c.id); linked.add(p.id); });
  const maxPer = opts.dual ? 2 : 3;
  const chip = (e, day) => {
    const cont = e.start < day && day !== ms && ((parseIso(day).getDay() + 6) % 7) !== 0;
    const label = e.title || '(untitled)';
    const until = e.end && e.end !== e.start && diffDays(e.start, e.end) > 2 ? ' → ' + fmtD(e.end) : '';
    return `<div class="ev s-${esc(e.status)} L-${e.layer} ${e.type === 'Work stoppage' ? 'stop' : ''} ${cont ? 'cont' : ''}" data-open="ev:${esc(e.id)}" data-evid="${esc(e.id)}" title="${esc(e.title)} · ${esc(fmtRange(e.start, e.end))}">${linked.has(e.id) ? '<span class="lk">🔗</span>' : ''}${cont ? '↳ ' : ''}${esc(label)}${esc(until)}</div>`;
  };
  const rank = (e) => (e.type === 'Work stoppage' ? 0 : ['Milestone', 'Concrete pour', 'Inspection'].includes(e.type) ? 1 : /shoot/i.test(e.type) ? 1 : 2);
  const lane = (day, layer) => {
    const monday = ((parseIso(day).getDay() + 6) % 7) === 0;
    // Multi-day items appear on their first day and at the start of each week, so key single-day events stay visible.
    const evs = eventsOn(day, layer, layer === 'P' ? opts.statuses : null)
      .filter((e) => e.start === day || monday || day === ms || (e.end && diffDays(e.start, e.end) <= 2))
      .sort((a, b) => rank(a) - rank(b) || a.start.localeCompare(b.start));
    const shown = evs.slice(0, maxPer);
    return `<div class="lane ${opts.dual ? layer : ''}">${shown.map((e) => chip(e, day)).join('')}${evs.length > maxPer ? `<span class="more">+${evs.length - maxPer} more</span>` : ''}</div>`;
  };
  return `<div class="cal" id="cal-${key}" style="grid-template-rows:auto repeat(${rows},1fr)">
    ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="dow">${d}</div>`).join('')}
    ${days.map((d) => {
      const D = parseIso(d), out = d < ms || d > me;
      const stopday = R().calendar.some((e) => e.type === 'Work stoppage' && overlaps(e.start, e.end, d, d));
      return `<div class="day ${out ? 'out' : ''} ${d === A ? 'today' : ''} ${stopday && opts.layers.C ? 'stopday' : ''}" data-open="day:${d}"><div class="dn"><span>${D.getDate()}</span>${d === A ? '<em>TODAY</em>' : ''}</div>
        ${opts.layers.C ? lane(d, 'C') : ''}${opts.layers.P ? lane(d, 'P') : ''}</div>`;
    }).join('')}
    ${opts.dual ? `<svg class="linksvg" id="links-${key}"></svg>` : ''}
  </div>`;
}
function drawLinks(key) {
  const svg = document.getElementById('links-' + key);
  const cal = document.getElementById('cal-' + key);
  if (!svg || !cal) return;
  const scale = stageScale || 1;
  const cr = cal.getBoundingClientRect();
  const pairs = linkedPairs(R().calendar);
  let html = '';
  pairs.forEach(([c, p]) => {
    // connect the two chips inside the same day cell (first day both are shown)
    const cell = $$('.day', cal).find((d) => d.querySelector(`[data-evid="${CSS.escape(c.id)}"]`) && d.querySelector(`[data-evid="${CSS.escape(p.id)}"]`));
    if (!cell) return;
    const ce = cell.querySelector(`[data-evid="${CSS.escape(c.id)}"]`);
    const pe = cell.querySelector(`[data-evid="${CSS.escape(p.id)}"]`);
    const a = ce.getBoundingClientRect(), b = pe.getBoundingClientRect();
    const x1 = (a.left - cr.left) / scale + 8, y1 = (a.top + a.height / 2 - cr.top) / scale;
    const x2 = (b.left - cr.left) / scale + 8, y2 = (b.top + b.height / 2 - cr.top) / scale;
    const mx = Math.min(x1, x2) - 14;
    html += `<path d="M${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}"/><circle cx="${x1}" cy="${y1}" r="4"/><circle cx="${x2}" cy="${y2}" r="4"/>`;
  });
  svg.innerHTML = html;
}

function s7() {
  const ym = UI.cal7 || nextMonth();
  const A = asOf();
  const up = R().calendar.filter((e) => e.layer === 'P' && passBasis(e) && (e.end || e.start) >= A && e.status !== 'completed').sort((a, b) => a.start.localeCompare(b.start)).slice(0, 12);
  return `${head(7, 'Production calendar & shooting schedule', 'Upcoming <em class="P">Shoots</em> &amp; Production Activities')}
  <div class="sbody">
   <div style="display:grid;grid-template-columns:1fr 470px;gap:18px;flex:1;min-height:0">
    <div class="calwrap rise d1">
      <div class="calhead"><button class="calnav" data-cal="7" data-step="-1" aria-label="Previous month">‹</button><h3>${esc(monthLabel(ym))}</h3><button class="calnav" data-cal="7" data-step="1" aria-label="Next month">›</button>
        <div class="fpills" style="margin-left:auto">${Object.entries(EVSTATUS).map(([k, s]) => `<button class="fpill ${UI.cal7Status.includes(k) ? 'on' : ''}" data-st7="${k}"><span class="d" style="background:${s.color}"></span>${esc({ scheduled: 'Blue · Scheduled', completed: 'Green · Completed', tentative: 'Yellow · Tentative', urgent: 'Red · Immediate coordination', unconfirmed: 'Gray · Not confirmed' }[k])}</button>`).join('')}</div></div>
      ${calendarHTML('7', ym, { layers: { C: false, P: true }, statuses: UI.cal7Status })}
    </div>
    <div class="calside rise d2">
      <div class="panel P" style="flex:1;min-height:0"><div class="ptitle">${ICON.cam}Upcoming events<span class="cnt">${up.length}</span></div>
        <div class="scroll uplist">${up.length ? up.map((e) => { const D = parseIso(e.start); return `<div class="u" data-open="ev:${esc(e.id)}"><div class="dt" style="border-color:${EVSTATUS[e.status] ? EVSTATUS[e.status].color : '#252044'}"><small>${MON3[D.getMonth()].toUpperCase()}</small><b>${D.getDate()}</b></div>
          <div class="ut"><b>${esc(e.title)}</b><div class="meta">${esc(e.type)} · ${esc(fmtRange(e.start, e.end))}</div><div class="meta">${evChip(e.status).replace('class="chip', 'style="font-size:14px;padding:0 8px" class="chip')} ${basisTag(e.basis)} ${e.cast ? (e.castConfirmed ? '<span class="basis Confirmed">Cast confirmed</span>' : '<span class="basis Pending">Cast not confirmed</span>') : ''}</div></div></div>`; }).join('')
          : emptyBox('No upcoming production activities', ['Cast coordination', 'Script reading', 'Production meetings', 'Location preparation', 'Educational content shooting', 'Film sequence shooting', 'Stakeholder presentations'])}</div>${pencil('calendar')}</div>
      <div class="panel" style="flex:none;padding:14px 18px"><div style="font-size:18px;line-height:1.4;color:var(--text2)">Cast availability is shown as <b>not confirmed</b> until each cast member confirms. Click any day or event for details.</div></div>
    </div>
   </div>
  </div>${foot(7)}`;
}

function s8() {
  const ig = R().integration, A = asOf();
  let ts = ig.timeSensitive.slice().sort((a, b) => (a.start || '9').localeCompare(b.start || '9'));
  if (UI.tsFilter === 'upcoming') ts = ts.filter((t) => !t.start || (t.end || t.start) >= A);
  if (UI.tsFilter === '90') ts = ts.filter((t) => t.start && diffDays(A, t.start) <= 90 && (t.end || t.start) >= A);
  if (UI.tsFilter === 'attention') ts = ts.filter((t) => !['ready', 'done'].includes(t.readiness));
  const alerts = allAlerts();
  const sevN = (s) => alerts.filter((a) => cap(a.severity) === s && isOpen(a.status)).length;
  return `${head(8, 'Construction & production integration', 'Where <em>Construction</em> Meets <em class="P">Production</em>')}
  <div class="sbody">
   <div class="integ">
    <div class="panel I rise d1"><div class="ptitle"><span class="tag" style="background:linear-gradient(135deg,var(--con) 50%,var(--pro) 50%)">A</span>Time-sensitive educational content<span class="cnt">${ts.length}</span></div>
      <div class="fpills" style="margin-bottom:10px">${[['upcoming', 'Upcoming'], ['90', 'Next 90 days'], ['attention', 'Not ready / not assessed'], ['all', 'All']].map(([k, l]) => `<button class="fpill ${UI.tsFilter === k ? 'on' : ''}" data-tsf="${k}">${l}</button>`).join('')}</div>
      <div class="scroll">${ts.length ? ts.map((t) => { const rd = READY[t.readiness] || READY.notassessed; return `<div class="tscard" data-open="ts:${esc(t.id)}">
        <div class="m">${ICON.hard.replace('<svg', '<svg width="16" height="16"')}${esc(t.milestone)} <span class="arrow-link">→</span> <span style="color:var(--pro)">Ep ${esc(pad(t.episode))}</span></div>
        <div class="r"><span class="chip ${rd.chip}">${esc(rd.label)}</span></div>
        <div class="e">${esc(t.scene)}</div>
        <div class="k"><span><b>Window</b>${t.start ? esc(fmtRange(t.start, t.end)) : ph('Window')}</span><span><b>Site condition</b>${val(t.condition, 'Define')}</span><span><b>Coordinator</b>${val(t.coordinator, 'Assign')}</span>${srcTag(t.src)}</div></div>`; }).join('')
        : emptyBox('No time-sensitive content in this view', ['Excavation', 'Foundation works', 'Structural works', 'Masonry', 'Roofing', 'Electrical / plumbing installation', 'Finishing works'])}</div>${pencil('integration')}</div>
    <div class="panel P rise d2"><div class="ptitle"><span class="tag">B</span>Non-time-sensitive content<span class="cnt">${ig.flexible.length}</span></div>
      <div style="font-size:17.5px;color:var(--muted);margin:-4px 0 10px;line-height:1.3">Can be shot independently of site progress — used to fill gaps and batch filming days.</div>
      <div class="scroll">${ig.flexible.length ? ig.flexible.map((f) => `<div class="tscard" data-open="fx:${esc(f.id)}"><div class="m" style="color:var(--pro)">${esc(f.category || 'Flexible scene')}</div><div class="r">${evChip(f.status)}</div><div class="e">${esc(f.scene)}</div>
        <div class="k"><span><b>Location</b>${val(f.location, 'Location')}</span><span><b>Window</b>${val(f.window, 'Flexible')}</span>${srcTag(f.src)}</div></div>`).join('')
        : emptyBox('No flexible scenes listed', ['Indoor conversations', 'Character interactions', 'Office scenes', 'Flashbacks', 'Standalone narrative sequences', 'Controlled location shoots'])}</div>${pencil('integration')}</div>
    <div class="panel I rise d3"><div class="ptitle"><span class="tag" style="background:var(--red);color:#fff">C</span>Production alerts<span class="cnt">${alerts.filter((a) => isOpen(a.status)).length}</span></div>
      <div class="sevcount" style="margin-bottom:10px">${SEV.slice().reverse().map((s) => `<span class="sev ${s}">${sevN(s)} ${s}</span>`).join('')}</div>
      <div class="scroll">${alerts.length ? alerts.map(alertCard).join('') : emptyBox('No alerts', null)}</div>${pencil('alerts')}</div>
   </div>
  </div>${foot(8)}`;
}
function alertCard(a) {
  return `<div class="alert" style="--sev:${sevColor(a.severity)}" ${a.auto ? '' : `data-open="al:${esc(a.id)}"`}>
    <div class="h">${a.auto ? '<span class="auto">AUTO</span>' : '<span style="color:var(--yellow)">PM</span>'}<span class="wsdot ${a.workstream === 'Construction' ? 'C' : a.workstream === 'Production' ? 'P' : 'I'}"></span>${esc(a.workstream)} · <span style="color:${sevColor(a.severity)}">${esc(cap(a.severity))}</span>${a.src ? ' ' + srcTag(a.src) : ''}</div>
    <div class="i">${esc(a.issue)}</div>
    <div class="a"><b>Action</b>${val(a.action, 'Required action')}</div>
    <div class="f"><span>Owner <b>${a.owner ? esc(a.owner) : '<span class="ph">Assign</span>'}</b></span><span>Target <b>${a.target ? esc(fmtD(a.target, true)) : '<span class="ph">Date</span>'}</b></span><span>Status <b>${esc(a.status || 'Open')}</b></span></div></div>`;
}

function s9() {
  const ym = UI.cal9 || nextMonth();
  const [ms, me] = monthBounds(ym);
  const inMonth = R().calendar.filter((e) => e.start && overlaps(e.start, e.end, ms, me) && passBasis(e));
  const pairs = linkedPairs(inMonth);
  const cN = inMonth.filter((e) => e.layer === 'C').length, pN = inMonth.filter((e) => e.layer === 'P').length;
  const stop = inMonth.filter((e) => e.type === 'Work stoppage');
  return `${head(9, 'Integrated monthly calendar', 'One <em>Shared</em> Project <em class="P">Calendar</em>')}
  <div class="sbody">
   <div class="ical">
    <div class="calwrap rise d1">
      <div class="calhead"><button class="calnav" data-cal="9" data-step="-1" aria-label="Previous month">‹</button><h3>${esc(monthLabel(ym))}</h3><button class="calnav" data-cal="9" data-step="1" aria-label="Next month">›</button>
        <div class="layerbtn" style="margin-left:auto"><button class="fpill ${UI.layers9.C ? 'on' : ''}" data-layer="C"><span class="wsdot C"></span>Construction layer</button><button class="fpill ${UI.layers9.P ? 'on' : ''}" data-layer="P"><span class="wsdot P"></span>Production layer</button></div></div>
      ${calendarHTML('9', ym, { layers: UI.layers9, dual: true })}
    </div>
    <div class="calside rise d2">
      <div class="panel" style="flex:none;padding:16px 18px"><div class="ptitle" style="font-size:21px;margin-bottom:10px">Legend</div>
        <div class="legend" style="flex-direction:column;align-items:flex-start;gap:8px">
          <span><i style="background:#d9a93a"></i>Construction · confirmed</span><span><i style="background:#e6cf86"></i>Construction · projected / tentative</span><span><i style="background:#8fd19e"></i>Construction · completed</span>
          <span><i style="background:repeating-linear-gradient(-45deg,#2f2957 0 4px,#1e1847 4px 8px)"></i>Work stoppage / no site access</span>
          <span><i style="background:var(--blue)"></i>Production · scheduled</span><span><i style="background:var(--yellow-s)"></i>Production · tentative</span><span><i style="background:var(--green)"></i>Production · completed</span><span><i style="background:var(--red)"></i>Requires immediate coordination</span>
          <span>🔗 Construction milestone ↔ educational shoot</span></div></div>
      <div class="panel I" style="flex:1;min-height:0"><div class="ptitle" style="font-size:21px">This month<span class="cnt">${cN} site · ${pN} production</span></div>
        <div class="scroll">
          ${pairs.length ? pairs.map(([c, p, how]) => `<div class="linkitem" data-open="ev:${esc(p.id)}"><b style="color:var(--yellow)">${esc(c.title)}</b><br>🔗 <b style="color:var(--pro)">${esc(p.title)}</b><div style="color:var(--muted);font-size:15.5px">${esc(fmtRange(p.start, p.end))} · ${how === 'explicit' ? 'linked' : 'same day'} — coordinate site access &amp; crew</div></div>`).join('')
          : `<div class="empty" style="font-size:17px"><b style="font-size:15px">No milestone ↔ shoot links this month</b>Link a production event to a construction activity in <i>Edit data → Calendar</i>.</div>`}
          ${stop.map((s) => `<div class="linkitem" data-open="ev:${esc(s.id)}" style="border-color:#3d3571"><b>Site access limitation</b><br>${esc(s.title)}<div style="color:var(--muted);font-size:15.5px">${esc(fmtRange(s.start, s.end))}</div></div>`).join('')}
          ${!pN ? `<div class="empty" style="font-size:17px;margin-top:8px"><b style="font-size:15px">No production activities on record for ${esc(monthLabel(ym))}</b>Add confirmed or tentative shoots, meetings and events.</div>` : ''}
        </div>${pencil('calendar')}</div>
    </div>
   </div>
  </div>${foot(9)}`;
}

function s10() {
  const r = R();
  const areas = ['Construction', 'Production', 'Integrated'];
  const risks = r.risks.filter(passBasis).filter((x) => passWs(x.area));
  const shown = risks.filter((x) => (UI.riskArea === 'All' || x.area === UI.riskArea) && (UI.riskStatus === 'all' || isOpen(x.status)));
  const decisions = r.decisions;
  const color = { Construction: 'var(--con)', Production: 'var(--pro)', Integrated: '#ecebf5' };
  return `${head(10, 'Risks, blockers & decisions required', 'What Needs Our <em>Attention?</em>')}
  <div class="sbody" style="gap:16px">
   <div class="rsum rise d1">${areas.map((a) => {
      const open = r.risks.filter((x) => x.area === a && isOpen(x.status));
      const hi = open.filter((x) => /high|critical/i.test(x.severity || '')).length;
      return `<div class="rs ${UI.riskArea === a ? 'on' : ''}" data-rarea="${a}"><span class="wsdot ${a[0]}" style="width:18px;height:54px"></span><div class="v" style="color:${color[a]}">${open.length}</div><div><div class="l">${a} risks</div><div class="s">${hi} high / critical · open</div></div></div>`;
    }).join('')}</div>
   <div class="risk">
    <div class="panel rise d2"><div class="ptitle">${ICON.alert}Risk &amp; issue tracker
       <div class="fpills" style="margin-left:auto">${['All'].concat(areas).map((a) => `<button class="fpill ${UI.riskArea === a ? 'on' : ''}" data-rarea="${a}">${a}</button>`).join('')}<button class="fpill ${UI.riskStatus === 'open' ? 'on' : ''}" data-rstat="${UI.riskStatus === 'open' ? 'all' : 'open'}">${UI.riskStatus === 'open' ? 'Open only' : 'Incl. resolved'}</button></div></div>
      <div class="scroll">${shown.length ? `<table class="t"><tr><th></th><th>Issue</th><th>Impact</th><th>Owner</th><th>Required action</th><th>Target</th><th>Status</th></tr>
        ${shown.map((x) => `<tr data-open="rk:${esc(x.id)}" style="cursor:pointer"><td class="strip"><i style="background:${color[x.area] || '#75779b'}"></i></td><td><div style="font-family:var(--f-cond);font-size:15px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)">${esc(x.area)} · ${esc(x.category || '')}</div><b>${esc(x.issue)}</b> ${srcTag(x.src)}</td><td>${val(x.impact, 'Impact')}</td><td>${val(x.owner, 'Assign')}</td><td>${val(x.action, 'Action')}</td><td style="white-space:nowrap">${x.target ? esc(fmtD(x.target, true)) : ph('Date')}</td><td><span class="sev ${cap(x.severity)}">${esc(cap(x.severity))}</span><div style="font-family:var(--f-cond);font-size:16px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin-top:4px">${esc(x.status || 'Open')}</div></td></tr>`).join('')}</table>`
        : emptyBox('No risks in this view', ['Technical concerns · drawing & approval delays · procurement · site constraints · contractor coordination', 'Cast availability · script approval delays · location readiness · schedule conflicts · content revisions', 'Construction delays affecting educational shoots · missed opportunities · unresolved dependencies'])}</div>${pencil('risks')}</div>
    <div class="panel I rise d3"><div class="ptitle">${ICON.flag}Decisions required<span class="cnt">${decisions.filter((d) => isOpen(d.status)).length} open</span></div>
      <div style="font-size:17px;color:var(--muted);margin:-4px 0 10px">Only items that need client, director or management approval.</div>
      <div class="scroll">${decisions.length ? decisions.map((d) => `<div class="dec" data-open="dec:${esc(d.id)}" style="cursor:pointer"><div class="w">Decision from: ${esc(d.from || 'Stakeholder')} ${d.needBy ? '· needed by ' + esc(fmtD(d.needBy, true)) : ''}</div><div class="q">${esc(d.decision)}</div><div class="c">${d.context ? esc(d.context) : ''}</div><div style="margin-top:6px"><span class="chip ${isOpen(d.status) ? 'yellow' : 'green'}" style="font-size:15px">${esc(d.status || 'Awaiting decision')}</span></div></div>`).join('')
        : `<div class="empty"><b>No decisions logged</b>Decisions are only listed when the PM records one that genuinely needs client, director or management approval. None are assumed.</div>`}</div>${pencil('decisions')}</div>
   </div>
  </div>${foot(10)}`;
}

function derivedOutlook() {
  const r = R(), nm = nextMonth(), [s, e] = monthBounds(nm);
  const C = [], P = [];
  r.construction.milestones.filter((m) => m.status !== 'completed' && overlaps(m.start, m.end, s, e)).forEach((m) => C.push({ cat: 'Target milestone', text: m.label, date: m.start, basis: m.basis, auto: 'Milestone register' }));
  r.construction.lookahead.filter((l) => l.affectsShoot).forEach((l) => C.push({ cat: 'Required coordination', text: l.activity + ' — coordinate with production', date: l.start, basis: l.basis, auto: 'Look-ahead' }));
  r.construction.lookahead.filter((l) => /concrete|inspection/i.test(l.activity) && !/stoppage/i.test(l.activity)).forEach((l) => C.push({ cat: 'Critical activity', text: l.activity, date: l.start, basis: l.basis, auto: 'Look-ahead' }));
  r.calendar.filter((x) => x.layer === 'P' && overlaps(x.start, x.end, s, e)).forEach((x) => P.push({ cat: /shoot/i.test(x.type) ? 'Shooting schedule' : 'Upcoming event', text: x.title + ' · ' + fmtRange(x.start, x.end), basis: x.basis, auto: 'Calendar' }));
  r.production.episodes.filter((x) => x.shootStart && overlaps(x.shootStart, x.shootEnd, s, e)).forEach((x) => P.push({ cat: 'Target episode', text: epLabel(x) + ' — target shoot window ' + fmtRange(x.shootStart, x.shootEnd), basis: 'Tentative', auto: 'Episode register' }));
  return { C, P };
}
function s11() {
  const o = R().outlook, nm = nextMonth(), dv = derivedOutlook();
  const groupList = (items0, cats, color) => cats.map((cat) => {
    const items = items0.length ? items0 : (color === 'var(--yellow)' ? dv.C : dv.P);
    const its = items.filter((x) => x.cat === cat);
    return `<div class="prio-group"><h5 style="color:${color}"><i></i>${esc(cat)}</h5>${its.length ? its.map((x) => `<div class="it">${esc(x.text)}${x.date ? `<small>${esc(fmtD(x.date, true))}</small>` : ''}${x.owner ? `<small>· ${esc(x.owner)}</small>` : ''} ${basisTag(x.basis)} ${srcTag(x.src)}${x.auto ? ` <span class="src" style="border-style:solid" title="Derived automatically from the ${esc(x.auto)}">From ${esc(x.auto)}</span>` : ''}</div>`).join('') : `<div class="it" style="border-left-style:dashed">${ph('Add ' + cat.toLowerCase())}</div>`}</div>`;
  }).join('');
  const top = o.top5.slice(0, 5);
  while (top.length < 5) top.push(null);
  return `${head(11, 'Next month outlook · ' + monthLabel(nm), 'The Road <em>Ahead</em>')}
  <div class="sbody" style="gap:18px">
   <div class="road">
    <div class="panel C rise d1"><div class="ptitle">${ICON.crane}Construction priorities</div><div class="scroll">${groupList(o.construction, ['Target milestone', 'Critical activity', 'Upcoming approval', 'Required coordination', 'Expected accomplishment'], 'var(--yellow)')}</div>${pencil('outlook')}</div>
    <div class="panel P rise d2"><div class="ptitle">${ICON.clap}Production priorities</div><div class="scroll">${groupList(o.production, ['Target episode', 'Shooting schedule', 'Cast coordination', 'Upcoming event', 'Expected deliverable'], 'var(--pro)')}</div>${pencil('outlook')}</div>
   </div>
   <div class="rise d3" style="flex:none"><div class="kicker" style="margin-bottom:10px;color:#fff;font-size:24px"><span class="num">5</span>Top priorities for next month <span style="font-size:17px;color:var(--muted);letter-spacing:.08em">ranked by urgency · impact · dependencies</span></div>
    <div class="top5">${top.map((t, i) => t ? `<div class="t5 ${i === 0 ? 'n1' : ''}"><div class="rk">${i + 1}</div><div class="ws"><span class="wsdot ${(t.workstream || 'I')[0]}"></span>${esc(t.workstream || 'Integrated')}</div><h5><span class="rnum">${i + 1}</span>${esc(t.title)}</h5><p>${t.why ? esc(t.why) : ''}${t.owner ? `<br><b style="color:var(--text2)">Owner: ${esc(t.owner)}</b>` : ''}</p></div>`
      : `<div class="t5" style="border-style:dashed"><div class="rk">${i + 1}</div><h5 style="color:#8688a7"><span class="rnum" style="color:#565876">${i + 1}</span>[Priority ${i + 1}]</h5><p>Set by the PM in Edit data → Outlook.</p></div>`).join('')}</div></div>
  </div>${foot(11)}`;
}

function s12() {
  const r = R(), cl = r.closing;
  const acc = cl.accomplishments.length ? cl.accomplishments : r.construction.accomplishments.map((a) => ({ text: a.text }));
  const shared = cl.shared.length ? cl.shared : r.outlook.top5.map((t) => ({ text: t.title }));
  const next = cl.nextSteps.length ? cl.nextSteps : allAlerts().filter((a) => isOpen(a.status) && /high|critical/i.test(a.severity)).slice(0, 5).map((a) => ({ text: a.action + ' — ' + a.issue.split(':')[0] }));
  const li = (arr, hint) => (arr.length ? `<ul>${arr.map((x) => `<li>${esc(x.text)}</li>`).join('')}</ul>` : `<div class="empty" style="font-size:18px">${esc(hint)}</div>`);
  return `<div class="shead rise"><div><div class="kicker"><span class="num">12</span>Closing &amp; alignment</div><h2 class="stitle">Building <em>Together.</em> Creating <em class="P">Together.</em></h2></div>
    <div class="smeta"><div class="period">Reporting period · <b>${esc(periodText())}</b></div></div></div><div class="hazard I rise d1"></div>
  <div class="sbody" style="gap:20px">
   <div class="close4">
    <div class="panel C rise d1"><div class="ptitle" style="font-size:22px">${ICON.check}Key accomplishments</div><div class="scroll">${li(acc, 'Key accomplishments are pulled from this month’s confirmed entries.')}</div>${pencil('closing')}</div>
    <div class="panel I rise d2"><div class="ptitle" style="font-size:22px">${ICON.link}Shared priorities</div><div class="scroll">${li(shared, 'Shared priorities follow the Top 5 for next month.')}</div>${pencil('closing')}</div>
    <div class="panel P rise d3"><div class="ptitle" style="font-size:22px">${ICON.clock}Immediate next steps</div><div class="scroll">${li(next, 'Add immediate next steps agreed in this meeting.')}${!cl.nextSteps.length && next.length ? '<div class="src" style="margin-top:8px">From high-priority alerts — confirm in the meeting</div>' : ''}</div>${pencil('closing')}</div>
    <div class="panel rise d4"><div class="ptitle" style="font-size:22px">${ICON.users}Stakeholder commitments</div><div class="scroll">${cl.commitments.length ? `<ul>${cl.commitments.map((c) => `<li><b style="font-family:var(--f-cond);letter-spacing:.06em;text-transform:uppercase;color:var(--yellow)">${esc(c.who)}</b> — ${esc(c.commitment)}</li>`).join('')}</ul>` : `<div class="empty" style="font-size:18px">Record each stakeholder’s commitment as agreed in the meeting.</div>`}</div>${pencil('closing')}</div>
   </div>
   <div class="quote rise d5"><img class="em" src="${IMG.emblem}" alt="Convengers emblem"><q>Every construction milestone creates an opportunity to tell the story. Every production activity brings the project closer to its vision.</q><img class="wm" src="${IMG.wordmark}" alt="Convengers — Construction Multiverse"></div>
  </div>${foot(12)}`;
}

const RENDER = [s1, s2, s3, s4, s5, sMep, s6, s7, s8, s9, s10, s11, s12];

/* ------------------------------------------------------------------ */
/* 9. Rendering, navigation, scaling                                   */
/* ------------------------------------------------------------------ */
let stageScale = 1;
function fit() {
  const vp = $('#viewport'), st = $('#stage');
  const w = vp.clientWidth, h = vp.clientHeight;
  stageScale = Math.min(w / 1920, h / 1080);
  st.style.transform = `translate(${(w - 1920 * stageScale) / 2}px, ${(h - 1080 * stageScale) / 2}px) scale(${stageScale})`;
  if (UI.slide === 9) requestAnimationFrame(() => drawLinks('9'));
}
function renderSlide(i, animate) {
  const st = $('#stage');
  let el = document.getElementById(SLIDES[i].id);
  if (!el) { el = document.createElement('section'); el.className = 'slide'; el.id = SLIDES[i].id; el.setAttribute('aria-label', SLIDES[i].title); st.appendChild(el); }
  const scrolls = $$('.scroll', el).map((s) => s.scrollTop);
  el.innerHTML = RENDER[i]();
  $$('img[data-mepimg]', el).forEach((im) => { const x = mepSheets().find((y) => y.id === im.dataset.mepimg); if (x) im.src = im.dataset.thumb ? x.thumb || x.src : x.src; });
  $$('.scroll', el).forEach((s, k) => { if (scrolls[k]) s.scrollTop = scrolls[k]; });
  if (UI.ws !== 'All') {
    $$('.panel.C,.fwcol.C', el).forEach((p) => { if (UI.ws === 'Production') p.style.opacity = '.35'; });
    $$('.panel.P,.fwcol.P', el).forEach((p) => { if (UI.ws === 'Construction') p.style.opacity = '.35'; });
  }
  if (el.classList.contains('on')) { fitTitle(el); fitBoxes(el); }
  if (!animate) $$('.rise', el).forEach((r) => (r.style.animation = 'none'));
  if (i === 9) requestAnimationFrame(() => requestAnimationFrame(() => drawLinks('9')));
}
function fitTitle(el) {
  const tt = $('.stitle', el);
  if (!tt) return;
  tt.style.fontSize = '';
  let fs = parseFloat(getComputedStyle(tt).fontSize) || 88;
  while (tt.offsetHeight > 104 && fs > 52) { fs -= 4; tt.style.fontSize = fs + 'px'; }
}
// Shrink the contents of a scrolling panel (to 80%, or its data-minzoom) until it fits; past that the panel scrolls.
function fitBoxes(el) {
  $$('.scroll', el).forEach((b) => {
    const kids = Array.from(b.children);
    kids.forEach((k) => (k.style.zoom = ''));
    let z = 1;
    const min = +(b.dataset.minzoom || 0.8);
    while (b.scrollHeight > b.clientHeight + 2 && z > min) { z = +(z - 0.04).toFixed(2); kids.forEach((k) => (k.style.zoom = z)); }
  });
}
function renderAll() {
  SLIDES.forEach((_, i) => { if (i === UI.slide) renderSlide(i, false); else { const el = document.getElementById(SLIDES[i].id); if (el) el.dataset.stale = '1'; } });
  renderChrome();
}
function go(i, opts = {}) {
  i = Math.max(0, Math.min(SLIDES.length - 1, i));
  const prev = UI.slide;
  if (opts.jump && i !== prev) { UI.back = prev; } else if (!opts.keepBack) UI.back = UI.back === i ? null : UI.back;
  UI.slide = i;
  const el = document.getElementById(SLIDES[i].id);
  if (!el || el.dataset.stale || !el.innerHTML || i !== prev) { renderSlide(i, true); if (el) delete el.dataset.stale; }
  $$('.slide').forEach((s) => s.classList.remove('on', 'back'));
  const cur = document.getElementById(SLIDES[i].id);
  void cur.offsetWidth;
  cur.classList.add('on');
  fitTitle(cur);
  fitBoxes(cur);
  if (i < prev) cur.classList.add('back');
  try { history.replaceState(null, '', '#slide-' + (i + 1)); } catch (e) { /* sandboxed */ }
  renderChrome();
}
function renderChrome() {
  const i = UI.slide, s = SLIDES[i];
  $('#slidelabel').innerHTML = `<b>${pad(i + 1)} / ${SLIDES.length}</b>${esc(s.title)}`;
  $('#progress').innerHTML = SLIDES.map((x, k) => `<button role="tab" aria-selected="${k === i}" aria-label="Slide ${k + 1}: ${esc(x.title)}" title="${pad(k + 1)} · ${esc(x.title)}" data-goto="${k}" data-ws="${x.ws}" class="${k === i ? 'on' : k < i ? 'done' : ''}"></button>`).join('');
  $('[data-act=prev]').disabled = i === 0;
  $('[data-act=next]').disabled = i === SLIDES.length - 1;
  const bc = $('#backchip');
  if (UI.back != null && UI.back !== i) { bc.classList.add('show'); bc.textContent = '↩ Back to ' + pad(UI.back + 1) + ' · ' + SLIDES[UI.back].short; } else bc.classList.remove('show');
  const ranges = [[1, 2], [3, 5], [6, 7], [8, 10], [11, 12]];
  $('#wsnav').innerHTML = NAV.map((n, k) => `<button class="navbtn ${i >= ranges[k][0] && i <= ranges[k][1] ? 'on' : ''}" data-goto="${n.slide}" data-jump="1"><i style="background:${n.color}"></i><span>${esc(n.label)}</span></button>`).join('');
  $('#tbPeriod').textContent = monthLabel(R_month()) + ' report · ' + periodText();
  const sel = $('#monthSel');
  const months = Object.keys(STORE.months).sort();
  sel.innerHTML = months.map((m) => `<option value="${m}" ${m === STORE.activeMonth ? 'selected' : ''}>${esc(monthLabel(m))}${m !== months[months.length - 1] ? ' (history)' : ''}</option>`).join('');
  document.body.classList.toggle('nosrc', !UI.showSrc);
  updateSaveState();
}

/* ------------------------------------------------------------------ */
/* 10. Detail modal                                                    */
/* ------------------------------------------------------------------ */
function openModal(kicker, title, body) {
  $('#modal').innerHTML = `<div class="mh"><h3><small>${esc(kicker)}</small>${title}</h3><button class="x" data-act="closemodal" aria-label="Close">✕</button></div><div class="mb">${body}</div>`;
  $('#modal').classList.add('show'); $('#scrim').classList.add('show');
}
function closeModal() { $('#modal').classList.remove('show'); if (!$('#drawer').classList.contains('show')) $('#scrim').classList.remove('show'); }
const kv = (pairs) => `<dl class="kv">${pairs.filter(Boolean).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
const editBtn = (tab) => `<div style="margin-top:16px" class="editonly"><button class="tbtn primary" data-act="edit" data-tab="${tab}">${ICON.edit}<span>Edit in data editor</span></button></div>`;

function openDetail(spec) {
  const [type, id] = spec.split(/:(.*)/s);
  const r = R();
  if (type === 'ev') {
    const e = r.calendar.find((x) => x.id === id); if (!e) return;
    const link = e.link ? r.calendar.find((x) => x.id === e.link) : null;
    const eps = String(e.episode || '').split(',').map((s) => s.trim()).filter(Boolean).map(epByN).filter(Boolean);
    openModal((e.layer === 'C' ? 'Construction' : 'Production') + ' · ' + e.type, esc(e.title), kv([
      ['Dates', esc(fmtRange(e.start, e.end))], ['Status', evChip(e.status) + (e.resched ? ' <span class="chip orange">Rescheduled</span>' : '')], ['Basis', basisTag(e.basis) + ' ' + srcTag(e.src)],
      ['Responsible', val(e.owner, 'Assign')], ['Location', val(e.location, 'Location')],
      e.layer === 'P' && ['Episodes', eps.length ? eps.map((x) => `<a href="#" data-open="ep:${esc(x.id)}" style="color:var(--pro)">${esc(epLabel(x))}</a>`).join('<br>') : ph('None linked')],
      e.layer === 'P' && ['Cast involved', e.cast ? esc(e.cast) : ph('Not listed')],
      e.layer === 'P' && ['Cast availability', e.castConfirmed ? '<span class="basis Confirmed">Confirmed</span>' : '<span class="basis Pending">Not confirmed</span> — never assumed'],
      e.layer === 'P' && ['Director & crew', val(e.crew, 'Crew coordination')],
      link && ['Linked construction', esc(link.title) + ' · ' + esc(fmtRange(link.start, link.end))],
      ['Notes', e.notes ? esc(e.notes) : '—'],
    ]) + editBtn('calendar'));
  } else if (type === 'day') {
    const evs = r.calendar.filter((e) => e.start && overlaps(e.start, e.end, id, id));
    openModal('Calendar day', esc(fmtD(id, true)), evs.length ? `<ul class="mlist">${evs.map((e) => `<li><span class="wsdot ${e.layer}"></span> <a href="#" data-open="ev:${esc(e.id)}" style="color:#fff"><b>${esc(e.title)}</b></a><br><small style="color:var(--muted)">${esc(e.type)} · ${esc(fmtRange(e.start, e.end))}</small> ${evChip(e.status)}</li>`).join('')}</ul>` : '<p>No activities on this day.</p>' + editBtn('calendar'));
  } else if (type === 'ep') {
    const e = r.production.episodes.find((x) => x.id === id); if (!e) return;
    const st = epStage(e);
    let grp = '';
    const body = stepsFor(e).map((s) => { const v = (e.steps || {})[s.k] || ''; const g = grp !== s.grp ? `<div class="sg">${esc(STEP_GROUPS[s.grp])}</div>` : ''; grp = s.grp; return g + `<span>${esc(s.label)}</span><span style="color:${STEP_COLORS[v] && v ? STEP_COLORS[v] : '#888aa8'};font-family:var(--f-cond);font-weight:800;letter-spacing:.06em;text-transform:uppercase;font-size:13px">${esc(STEP_VALS[v])}</span>`; }).join('');
    openModal('Episode ' + pad(e.n) + ' · ' + (e.kind === 'standalone' ? 'Standalone episode' : '3:00 — 1:30 educational + 1:30 film'), esc(e.title), kv([
      ['Topic', esc(e.topic)], ['Linked construction scope', esc(e.scope || '—')], ['Stage', `<span class="chip" style="color:${STAGES[st].color}">${esc(STAGES[st].label)}</span>`],
      ['Target shoot window', (e.shootStart ? esc(fmtRange(e.shootStart, e.shootEnd)) : ph('Not set')) + ` <span class="basis Pending">Tracker: ${esc(e.trackerStatus || '—')}</span>`],
      ['Location', esc(e.location || '—')], ['Director', esc(e.director || '—')], ['Characters', e.cast && e.cast.length ? esc(e.cast.join(', ')) : '—'],
      e.remark && ['Tracker remark', esc(e.remark) + ' ' + srcTag(e.src)], e.note && ['PM note', esc(e.note)],
    ]) + `<div class="steps">${body}</div>` + editBtn('episodes'));
  } else if (type === 'milestone') {
    const m = r.construction.milestones.find((x) => x.id === id); if (!m) return;
    const passed = (m.end || m.start) < asOf() && m.status !== 'completed';
    openModal('Construction milestone', esc(m.label), kv([['Date', esc(fmtRange(m.start, m.end))], ['Status', esc(m.status) + (passed ? ' <span class="chip red">Date passed — confirm</span>' : '')], ['Basis', basisTag(m.basis) + ' ' + srcTag(m.src)], ['Critical', m.critical ? 'Yes' : 'No'], ['Days from as-of date', String(diffDays(asOf(), m.start))], m.note && ['Note', esc(m.note)]]) + editBtn('milestones'));
  } else if (type === 'look') {
    const l = r.construction.lookahead.find((x) => x.id === id); if (!l) return;
    openModal('Look-ahead · Week ' + l.week, esc(l.activity), kv([['Target schedule', val(l.schedule, 'Schedule')], ['Responsible', val(l.owner, 'Assign')], ['Status', esc(l.status)], ['Dependencies', l.deps ? esc(l.deps) : '—'], ['Required approvals', l.approvals ? esc(l.approvals) : '—'], ['Affects shooting', l.affectsShoot ? 'Yes — coordinate with production' : 'No'], ['Basis', basisTag(l.basis) + ' ' + srcTag(l.src)]]) + editBtn('lookahead'));
  } else if (type === 'ts') {
    const t = r.integration.timeSensitive.find((x) => x.id === id); if (!t) return;
    const ep = epByN(t.episode);
    openModal('Time-sensitive educational content', esc(t.scene), kv([['Related milestone', esc(t.milestone)], ['Episode', ep ? esc(epLabel(ep)) : esc(t.episode)], ['Target shooting window', t.start ? esc(fmtRange(t.start, t.end)) : ph('Window')], ['Required site condition', val(t.condition, 'Define')], ['Responsible coordinator', val(t.coordinator, 'Assign')], ['Readiness', `<span class="chip ${(READY[t.readiness] || READY.notassessed).chip}">${esc((READY[t.readiness] || READY.notassessed).label)}</span>`], ['Source', srcTag(t.src) || 'PM entry']]) + editBtn('integration'));
  } else if (type === 'fx') {
    const f = r.integration.flexible.find((x) => x.id === id); if (!f) return;
    openModal('Non-time-sensitive content', esc(f.scene), kv([['Category', esc(f.category)], ['Location', val(f.location, 'Location')], ['Window', val(f.window, 'Flexible')], ['Status', evChip(f.status)], ['Notes', f.notes ? esc(f.notes) : '—']]) + editBtn('integration'));
  } else if (type === 'al') {
    const a = r.integration.alerts.find((x) => x.id === id); if (!a) return;
    openModal('Production alert · ' + a.workstream, esc(a.issue), kv([['Workstream', esc(a.workstream)], ['Required action', val(a.action, 'Action')], ['Responsible', val(a.owner, 'Assign')], ['Target date', a.target ? esc(fmtD(a.target, true)) : ph('Date')], ['Status', esc(a.status)], ['Severity', `<span class="sev ${cap(a.severity)}">${esc(cap(a.severity))}</span>`], a.src && ['Source', esc(a.src)]]) + editBtn('alerts'));
  } else if (type === 'rk') {
    const x = r.risks.find((y) => y.id === id); if (!x) return;
    openModal(x.area + ' risk · ' + (x.category || ''), esc(x.issue), kv([['Impact', val(x.impact, 'Impact')], ['Owner', val(x.owner, 'Assign')], ['Required action', val(x.action, 'Action')], ['Target date', x.target ? esc(fmtD(x.target, true)) : ph('Date')], ['Status', esc(x.status)], ['Severity', `<span class="sev ${cap(x.severity)}">${esc(cap(x.severity))}</span>`], x.src && ['Source', esc(x.src)]]) + editBtn('risks'));
  } else if (type === 'dec') {
    const d = r.decisions.find((y) => y.id === id); if (!d) return;
    openModal('Decision required from ' + (d.from || 'stakeholder'), esc(d.decision), kv([['Context', d.context ? esc(d.context) : '—'], ['Needed by', d.needBy ? esc(fmtD(d.needBy, true)) : ph('Date')], ['Status', esc(d.status)]]) + editBtn('decisions'));
  } else if (type === 'exec') {
    const ex = execCounts()[id] || [];
    const names = { completed: 'Completed shoots this month', ongoing: 'Shoots ongoing today', upcoming: 'Upcoming shoots', resched: 'Rescheduled shoots' };
    openModal('Production execution', esc(names[id]), ex.length ? `<ul class="mlist">${ex.map((e) => `<li><a href="#" data-open="ev:${esc(e.id)}" style="color:#fff"><b>${esc(e.title)}</b></a> — ${esc(fmtRange(e.start, e.end))} ${evChip(e.status)} ${basisTag(e.basis)}</li>`).join('')}</ul>` : '<p>None recorded.</p>' + editBtn('calendar'));
  } else if (type === 'mep') {
    const x = (r.construction.mepItems || []).find((y) => y.id === id); if (!x) return;
    const refs = mepRefSheets(x.ref);
    openModal(mepDisc(x.disc).label + ' · placement to align with the architectural plans', esc(x.item || '(untitled)'), kv([
      ['Room / floor', val(x.location, 'Location')], ['Drawing reference', x.ref ? esc(x.ref) : ph('Sheet')],
      ['To align', x.align ? esc(x.align) : '—'], ['Status', mepStatChip(x.status)], ['Responsible', val(x.owner, 'Assign')],
      ['Target date', x.target ? esc(fmtD(x.target, true)) : ph('Date')],
      ['Agreed outcome', x.decision ? esc(x.decision) : ph('Not yet agreed — record it after the meeting')],
    ]) + (refs.length ? `<div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">${refs.map((y) => `<button class="tbtn" data-mepzoom="${esc(y.id)}">View ${esc(y.code)}</button>`).join('')}</div>` : '') + editBtn('mep'));
  } else if (type === 'broll') {
    const b = r.production.broll; if (!b) return;
    openModal('Supporting footage', esc(b.title), kv([['Topic', esc(b.topic)], ['Date', esc(fmtD(b.date, true))], ['Status', evChip(b.status)], ['Basis', basisTag(b.basis) + ' ' + srcTag(b.src)], ['Location', esc(b.location || '')]]));
  }
}

/* ------------------------------------------------------------------ */
/* 11. Data editor (drawer)                                            */
/* ------------------------------------------------------------------ */
const sel = (opts) => ({ t: 'select', opts });
const HSEL = sel(Object.entries(HEALTH).map(([k, v]) => [k, v.label]));
const BSEL = sel(BASIS.map((b) => [b, b]));
const ESEL = sel(Object.entries(EVSTATUS).map(([k, v]) => [k, v.label]));
const SEVSEL = sel(SEV.map((s) => [s, s]));
const STATSEL = sel(['Open', 'In Progress', 'Verify', 'Resolved', 'Closed'].map((s) => [s, s]));
const LISTS = {
  accomplishments: { path: 'construction.accomplishments', title: 'A · Monthly accomplishments', hint: 'Only completed, verified items for this reporting month.', fields: [['text', 'Accomplishment', 'text', 'wall'], ['cat', 'Category', sel(['Completed construction activity', 'Approved drawing / document', 'Completed inspection', 'Procurement', 'Site development'].map((x) => [x, x]))], ['date', 'Date', 'date'], ['basis', 'Basis', BSEL], ['owner', 'Responsible', 'text']], defaults: { basis: 'Actual', cat: 'Completed construction activity' } },
  ongoing: { path: 'construction.ongoing', title: 'B · Ongoing activities', fields: [['text', 'Activity', 'text', 'wall'], ['cat', 'Category', sel(['Construction activity', 'Engineering coordination', 'Design finalization', 'Procurement & deliveries', 'Contractor activity', 'Site activity'].map((x) => [x, x]))], ['owner', 'Responsible', 'text'], ['basis', 'Basis', BSEL]], defaults: { basis: 'Actual', cat: 'Construction activity' } },
  pending: { path: 'construction.pending', title: 'C · Pending activities', fields: [['text', 'Item', 'text', 'wall'], ['cat', 'Category', sel(['Pending approval', 'Outstanding drawing', 'Pending procurement', 'Required decision', 'Awaiting coordination'].map((x) => [x, x]))], ['owner', 'Responsible', 'text'], ['due', 'Needed by', 'date'], ['basis', 'Basis', BSEL]], defaults: { basis: 'Pending', cat: 'Pending approval' } },
  milestones: { path: 'construction.milestones', title: 'D · Construction milestones', hint: '"Current" can be set explicitly; otherwise the first milestone not completed is treated as current.', fields: [['label', 'Milestone', 'text', 'wall'], ['start', 'Date / start', 'date'], ['end', 'End (optional)', 'date'], ['status', 'Status', sel([['upcoming', 'Upcoming'], ['current', 'Current'], ['completed', 'Completed'], ['delayed', 'Delayed']])], ['basis', 'Basis', BSEL], ['critical', 'Critical date', 'bool'], ['owner', 'Responsible', 'text'], ['note', 'Note', 'text', 'w2']], defaults: { status: 'upcoming', basis: 'Projected' } },
  concerns: { path: 'construction.concerns', title: 'E · Construction concerns', fields: [['issue', 'Identified issue', 'text', 'wall'], ['impact', 'Impact on the project', 'textarea', 'wall'], ['owner', 'Responsible person', 'text'], ['target', 'Target resolution', 'date'], ['action', 'Required action', 'text', 'wall'], ['severity', 'Severity', SEVSEL], ['status', 'Status', STATSEL]], defaults: { severity: 'Medium', status: 'Open' } },
  lookahead: { path: 'construction.lookahead', title: 'Next month look-ahead', hint: 'Week 1 = days 1–7, Week 2 = 8–14, Week 3 = 15–21, Week 4 = 22–end of month.', fields: [['activity', 'Activity', 'text', 'wall'], ['week', 'Week', sel([[1, 'Week 1'], [2, 'Week 2'], [3, 'Week 3'], [4, 'Week 4']])], ['schedule', 'Target schedule (text)', 'text'], ['start', 'Start', 'date'], ['end', 'End', 'date'], ['owner', 'Responsible', 'text'], ['status', 'Status', sel(['Planned', 'Ready', 'In progress', 'On hold', 'Delayed', 'Completed'].map((x) => [x, x]))], ['deps', 'Dependencies', 'text', 'w2'], ['approvals', 'Required approvals', 'text', 'w2'], ['basis', 'Basis', BSEL], ['affectsShoot', 'May affect production shooting', 'bool']], defaults: { week: 1, status: 'Planned', basis: 'Projected' } },
  prodprep: { path: 'production.prep', title: 'B · Production preparation', hint: 'Cast availability must never be assumed — keep it "Not yet assessed" until confirmed.', fields: [['area', 'Area', 'text'], ['status', 'Status', HSEL], ['note', 'Note', 'text', 'wall']], defaults: { status: 'none' } },
  calendar: { path: 'calendar', title: 'Calendar events (both layers)', hint: 'Construction layer = site activities, engineering deadlines, inspections, deliveries, milestones. Production layer = shoots, cast coordination, script deadlines, meetings, events. Link a production event to a construction event to connect them on the shared calendar.', fields: [['title', 'Title', 'text', 'wall'], ['layer', 'Layer', sel([['P', 'Production'], ['C', 'Construction']])], ['type', 'Type', sel(P_TYPES.concat(C_TYPES).filter((v, i, a) => a.indexOf(v) === i).map((x) => [x, x]))], ['start', 'Start', 'date'], ['end', 'End (optional)', 'date'], ['status', 'Calendar status', ESEL], ['basis', 'Basis', BSEL], ['owner', 'Responsible / coordinator', 'text'], ['location', 'Location', 'text'], ['episode', 'Episode numbers (e.g. 5,6)', 'text'], ['crew', 'Director & crew', 'text'], ['cast', 'Cast involved', 'text', 'wall'], ['castConfirmed', 'Cast availability confirmed', 'bool'], ['resched', 'Rescheduled', 'bool'], ['link', 'Linked construction event', 'link'], ['notes', 'Notes', 'textarea', 'wall']], defaults: { layer: 'P', type: 'Educational + film shoot', status: 'tentative', basis: 'Tentative' }, sort: (a, b) => (a.start || '').localeCompare(b.start || ''), filterable: true },
  timeSensitive: { path: 'integration.timeSensitive', title: 'A · Time-sensitive educational content', fields: [['scene', 'Episode / scene', 'text', 'wall'], ['milestone', 'Related construction milestone', 'text', 'w2'], ['episode', 'Episode no.', 'text'], ['readiness', 'Readiness', sel(Object.entries(READY).map(([k, v]) => [k, v.label]))], ['start', 'Shoot window start', 'date'], ['end', 'Shoot window end', 'date'], ['condition', 'Required site condition', 'text', 'w2'], ['coordinator', 'Responsible coordinator', 'text']], defaults: { readiness: 'notassessed' }, sort: (a, b) => (a.start || '9').localeCompare(b.start || '9') },
  flexible: { path: 'integration.flexible', title: 'B · Non-time-sensitive content', fields: [['scene', 'Scene / episode', 'text', 'wall'], ['category', 'Category', sel(['Indoor conversation', 'Character interaction', 'Office scene', 'Flashback', 'Standalone narrative / pre-construction story', 'Controlled location shoot', 'Other'].map((x) => [x, x]))], ['location', 'Location', 'text'], ['window', 'Window', 'text'], ['status', 'Status', ESEL], ['notes', 'Notes', 'text', 'wall']], defaults: { status: 'unconfirmed', category: 'Character interaction' } },
  alerts: { path: 'integration.alerts', title: 'C · Production alerts (PM-entered)', hint: 'AUTO alerts are generated from the dates already in the deck and cannot be edited here; add your own coordination alerts below.', fields: [['issue', 'Issue / upcoming requirement', 'text', 'wall'], ['workstream', 'Related workstream', sel(['Construction', 'Production', 'Integrated'].map((x) => [x, x]))], ['severity', 'Severity', SEVSEL], ['action', 'Required action', 'text', 'wall'], ['owner', 'Responsible person', 'text'], ['target', 'Target date', 'date'], ['status', 'Current status', STATSEL]], defaults: { workstream: 'Integrated', severity: 'Medium', status: 'Open' } },
  risks: { path: 'risks', title: 'Risk & issue register', fields: [['issue', 'Issue', 'text', 'wall'], ['area', 'Area', sel(['Construction', 'Production', 'Integrated'].map((x) => [x, x]))], ['category', 'Category', 'text'], ['impact', 'Impact', 'textarea', 'wall'], ['owner', 'Owner', 'text'], ['target', 'Target date', 'date'], ['action', 'Required action', 'text', 'wall'], ['severity', 'Severity', SEVSEL], ['status', 'Status', STATSEL]], defaults: { area: 'Construction', severity: 'Medium', status: 'Open' } },
  decisions: { path: 'decisions', title: 'Decisions required from stakeholders', hint: 'Only decisions that genuinely require client, director or management approval.', fields: [['decision', 'Decision needed', 'text', 'wall'], ['from', 'From', sel(['Client', 'Director', 'Management'].map((x) => [x, x]))], ['needBy', 'Needed by', 'date'], ['context', 'Context / options', 'textarea', 'wall'], ['status', 'Status', sel(['Awaiting decision', 'Decided', 'Deferred'].map((x) => [x, x]))]], defaults: { from: 'Client', status: 'Awaiting decision' } },
  mepItems: { path: 'construction.mepItems', title: 'MEP placement items for alignment', hint: 'Fixtures and equipment whose placement is to be aligned with the architectural plans at the design meeting. "Drawing reference" uses the sheet codes (e.g. ME-2, EE-3, P-2) so the slide can open the sheet. Fill in "Agreed outcome" only once it is agreed.', fields: [['item', 'Fixture / equipment', 'text', 'wall'], ['disc', 'Discipline', sel([['M', 'Mechanical'], ['P', 'Plumbing'], ['E', 'Electrical']])], ['location', 'Room / floor', 'text'], ['ref', 'Drawing reference', 'text'], ['align', 'What to align with the architectural plans', 'textarea', 'wall'], ['status', 'Status', sel(Object.keys(MEPSTAT).map((x) => [x, x]))], ['owner', 'Responsible', 'text'], ['target', 'Target date', 'date'], ['decision', 'Agreed outcome (after the meeting)', 'textarea', 'wall']], defaults: { disc: 'M', status: 'For alignment' } },
  outC: { path: 'outlook.construction', title: 'Construction priorities (next month)', fields: [['text', 'Priority', 'text', 'wall'], ['cat', 'Group', sel(['Target milestone', 'Critical activity', 'Upcoming approval', 'Required coordination', 'Expected accomplishment'].map((x) => [x, x]))], ['date', 'Date', 'date'], ['owner', 'Owner', 'text'], ['basis', 'Basis', BSEL]], defaults: { cat: 'Target milestone', basis: 'Projected' } },
  outP: { path: 'outlook.production', title: 'Production priorities (next month)', fields: [['text', 'Priority', 'text', 'wall'], ['cat', 'Group', sel(['Target episode', 'Shooting schedule', 'Cast coordination', 'Upcoming event', 'Expected deliverable'].map((x) => [x, x]))], ['date', 'Date', 'date'], ['owner', 'Owner', 'text'], ['basis', 'Basis', BSEL]], defaults: { cat: 'Target episode', basis: 'Tentative' } },
  top5: { path: 'outlook.top5', title: 'Top 5 priorities (in rank order)', hint: 'Use ↑ ↓ to rank by urgency, impact and dependencies. Only the first five are shown.', fields: [['title', 'Priority', 'text', 'wall'], ['workstream', 'Workstream', sel(['Construction', 'Production', 'Integrated'].map((x) => [x, x]))], ['owner', 'Owner', 'text'], ['why', 'Why it matters', 'text', 'wall']], defaults: { workstream: 'Integrated' } },
  clAcc: { path: 'closing.accomplishments', title: 'Key accomplishments', hint: 'Leave empty to use this month’s construction accomplishments.', fields: [['text', 'Accomplishment', 'text', 'wall']] },
  clShared: { path: 'closing.shared', title: 'Shared priorities', hint: 'Leave empty to use the Top 5.', fields: [['text', 'Priority', 'text', 'wall']] },
  clNext: { path: 'closing.nextSteps', title: 'Immediate next steps', fields: [['text', 'Next step', 'text', 'wall']] },
  clCommit: { path: 'closing.commitments', title: 'Stakeholder commitments', fields: [['who', 'Stakeholder', 'text'], ['commitment', 'Commitment', 'text', 'w2']] },
};
const TABS = [
  ['info', 'Project info'], ['overview', 'Overview & health'], ['construction', 'Construction A–C'], ['milestones', 'Milestones'], ['concerns', 'Concerns'], ['lookahead', 'Look-ahead'], ['mep', 'MEP alignment'],
  ['prodprep', 'Production'], ['episodes', 'Episodes'], ['calendar', 'Calendar'], ['integration', 'Integration'], ['alerts', 'Alerts'], ['risks', 'Risks'], ['decisions', 'Decisions'], ['outlook', 'Outlook'], ['closing', 'Closing'], ['history', 'History & files'],
];
const TAB_LISTS = { construction: ['accomplishments', 'ongoing', 'pending'], milestones: ['milestones'], concerns: ['concerns'], lookahead: ['lookahead'], mep: ['mepItems'], prodprep: ['prodprep'], calendar: ['calendar'], integration: ['timeSensitive', 'flexible'], alerts: ['alerts'], risks: ['risks'], decisions: ['decisions'], outlook: ['outC', 'outP', 'top5'], closing: ['clAcc', 'clShared', 'clNext', 'clCommit'] };
let calEditFilter = { layer: 'all', month: 'all' };
let lastAdded = null;

function fieldHTML(path, f, value) {
  const [k, label, type, w] = f;
  const id = 'f_' + path.replace(/\W/g, '_') + '_' + k;
  const dp = `data-path="${esc(path + '.' + k)}"`;
  const cls = 'fld ' + (w || '');
  if (type === 'bool') return `<div class="${cls} chk"><input type="checkbox" id="${id}" ${dp} ${value ? 'checked' : ''}><label for="${id}">${esc(label)}</label></div>`;
  if (type === 'textarea') return `<div class="${cls}"><label for="${id}">${esc(label)}</label><textarea id="${id}" ${dp}>${esc(value || '')}</textarea></div>`;
  if (type === 'link') {
    const cs = R().calendar.filter((e) => e.layer === 'C').sort((a, b) => (a.start || '').localeCompare(b.start || ''));
    return `<div class="${cls}"><label for="${id}">${esc(label)}</label><select id="${id}" ${dp}><option value="">— none —</option>${cs.map((c) => `<option value="${esc(c.id)}" ${c.id === value ? 'selected' : ''}>${esc(fmtD(c.start) + ' · ' + c.title.slice(0, 60))}</option>`).join('')}</select></div>`;
  }
  if (type && type.t === 'select') return `<div class="${cls}"><label for="${id}">${esc(label)}</label><select id="${id}" ${dp}>${type.opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
  const it = type === 'date' ? 'date' : type === 'number' ? 'number' : type === 'month' ? 'month' : 'text';
  return `<div class="${cls}"><label for="${id}">${esc(label)}</label><input type="${it}" id="${id}" ${dp} value="${esc(value == null ? '' : value)}"></div>`;
}
function listEditor(key) {
  const L = LISTS[key];
  const arr = getPath(R(), L.path) || [];
  let idx = arr.map((x, i) => i);
  let filterBar = '';
  if (L.filterable) {
    const months = Array.from(new Set(arr.map((e) => (e.start || '').slice(0, 7)).filter(Boolean))).sort();
    idx = idx.filter((i) => (calEditFilter.layer === 'all' || arr[i].layer === calEditFilter.layer) && (calEditFilter.month === 'all' || (arr[i].start || '').slice(0, 7) === calEditFilter.month || (calEditFilter.month === '' && !arr[i].start)));
    filterBar = `<div class="frow" style="--cols:2"><div class="fld"><label>Show layer</label><select data-calfilter="layer"><option value="all">Both layers</option><option value="C" ${calEditFilter.layer === 'C' ? 'selected' : ''}>Construction</option><option value="P" ${calEditFilter.layer === 'P' ? 'selected' : ''}>Production</option></select></div>
      <div class="fld"><label>Show month</label><select data-calfilter="month"><option value="all">All months</option>${months.map((m) => `<option value="${m}" ${calEditFilter.month === m ? 'selected' : ''}>${esc(monthLabel(m))}</option>`).join('')}</select></div></div>`;
  }
  if (L.sort) idx.sort((a, b) => L.sort(arr[a], arr[b]));
  return `<div class="dsec"><h3>${esc(L.title)} <span style="color:var(--muted);font-size:13px">(${arr.length})</span></h3>${L.hint ? `<p class="hint">${esc(L.hint)}</p>` : ''}${filterBar}
    ${idx.map((i) => { const it = arr[i]; const p = L.path + '.' + i; return `<div class="item ${it.id && it.id === lastAdded ? 'new' : ''}" data-id="${esc(it.id || '')}"><div class="ibar"><span class="n">#${i + 1}${it.src ? ' · <span class="src">Tracker baseline</span>' : ''}</span>
      ${it.src ? `<button class="ib" data-verify="${esc(p)}" title="Mark as verified by the PM (removes the baseline tag)">✓ Verified</button>` : ''}
      <button class="ib" data-move="${esc(L.path)}" data-i="${i}" data-d="-1" title="Move up">↑</button><button class="ib" data-move="${esc(L.path)}" data-i="${i}" data-d="1" title="Move down">↓</button><button class="ib del" data-del="${esc(L.path)}" data-i="${i}">Delete</button></div>
      <div class="frow" style="--cols:3">${L.fields.map((f) => fieldHTML(p, f, it[f[0]])).join('')}</div></div>`; }).join('')}
    <button class="addbtn" data-add="${key}">+ Add ${esc(L.title.replace(/^[A-E] · /, '').toLowerCase())}</button></div>`;
}
function single(path, label, type, w) { return fieldHTML(path.split('.').slice(0, -1).join('.'), [path.split('.').pop(), label, type, w], getPath(R(), path)); }

function drawerBody(tab) {
  const r = R();
  if (TAB_LISTS[tab]) {
    let pre = '';
    if (tab === 'construction') pre = `<div class="dsec"><h3>Construction status</h3><div class="frow" style="--cols:3">${single('construction.status', 'Overall construction status', HSEL)}${single('construction.phase', 'Current construction phase', 'text', 'w2')}${single('construction.progressActual', 'Actual progress % (optional)', 'number')}${single('construction.progressPlanned', 'Planned progress % (optional)', 'number')}${single('construction.progressAsOf', 'Progress as of', 'date')}${single('construction.summary', 'Construction summary (overview slide)', 'textarea', 'wall')}</div><p class="hint">Progress is never estimated: the overview shows a percentage only when you enter the actual figure.</p></div>`;
    if (tab === 'mep') pre = `<div class="dsec"><h3>Design alignment meeting</h3><p class="hint">The drawing sheets themselves are embedded when the deck is built (src/mep/). Enter the meeting date only once it is set.</p><div class="frow" style="--cols:2">${single('construction.mepMeeting', 'Meeting date', 'date')}${single('construction.mepAttendees', 'Attendees', 'text')}</div></div>`;
    if (tab === 'prodprep') pre = `<div class="dsec"><h3>Production status</h3><div class="frow" style="--cols:3">${single('production.status', 'Overall production status', HSEL)}${single('production.summary', 'Production summary (overview slide)', 'textarea', 'wall')}</div></div>`;
    return pre + TAB_LISTS[tab].map(listEditor).join('');
  }
  if (tab === 'info') {
    return `<div class="dsec"><h3>Project information</h3><p class="hint">The reporting period appears on every slide. The presentation date is also the "as of" date used for countdowns and automatic alerts (today's date is used when empty).</p>
      <div class="frow" style="--cols:2">
        <div class="fld"><label>Reporting month</label><input type="text" value="${esc(monthLabel(r.info.month))}" disabled></div>
        ${single('info.period', 'Reporting period (e.g. November 1 – 30, 2026)', 'text')}
        ${single('info.presentationDate', 'Presentation date', 'date')}
        ${single('info.preparedBy', 'Prepared by', 'text')}
        ${single('info.note', 'Data sources (shown on slide 2)', 'text', 'wall')}
      </div><p class="hint">To report on a different month, use <b>History &amp; files → Start a new reporting month</b>. Earlier months stay in the history.</p></div>`;
  }
  if (tab === 'overview') {
    return `<div class="dsec"><h3>Overall project health</h3><div class="frow" style="--cols:2">${single('overall.health', 'Overall project health', HSEL)}<div></div>${single('overall.summary', 'Executive summary (2–3 sentences)', 'textarea', 'wall')}</div></div>
      <div class="dsec"><h3>Workstream status</h3><div class="frow" style="--cols:2">${single('construction.status', 'Construction status', HSEL)}${single('production.status', 'Production status', HSEL)}${single('construction.phase', 'Current construction phase', 'text', 'wall')}${single('construction.summary', 'Construction summary', 'textarea', 'wall')}${single('production.summary', 'Production summary', 'textarea', 'wall')}</div></div>`;
  }
  if (tab === 'episodes') {
    const eps = r.production.episodes.map((e, i) => [e, i]).sort((a, b) => a[0].n - b[0].n);
    const cols = STEPS;
    return `<div class="dsec"><h3>Episode pipeline</h3><p class="hint">Set each step per episode. Ep 1 &amp; 24 are standalone (one shoot step). Ep 2–23 are 3:00 episodes: a 1:30 educational segment and a 1:30 film / story segment, each with its own shoot step. "Not reported" (blank) is shown as grey — nothing is assumed.</p>
      <div style="overflow:auto"><table class="eptable"><tr><th>Ep</th>${cols.map((s) => `<th title="${esc(s.label)}">${esc(s.label.replace('Educational content validation', 'Edu valid.').replace('Storyboard & scene preparation', 'Storyb.').replace('Cast availability confirmed', 'Cast').replace('Location confirmed', 'Location').replace('Educational segment shot (1:30)', 'Shot edu').replace('Film / story segment shot (1:30)', 'Shot film').replace('Standalone episode shot', 'Shot (std)').replace('Script development', 'Script').replace('Script approval', 'Approval').replace('Content delivered', 'Delivered').replace('Final approval', 'Final'))}</th>`).join('')}</tr>
      ${eps.map(([e, i]) => `<tr><td title="${esc(e.title)}">${pad(e.n)} ${esc(e.title.slice(0, 14))}</td>${cols.map((s) => { if (s.only && s.only !== e.kind) return '<td style="color:#312b5b">—</td>'; const v = (e.steps || {})[s.k] || ''; return `<td><select class="v-${v}" data-path="production.episodes.${i}.steps.${s.k}">${Object.entries(STEP_VALS).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></td>`; }).join('')}</tr>`).join('')}
      </table></div></div>
      <div class="dsec"><h3>Episode details</h3><p class="hint">Titles, topics and shoot windows come from the Master Tracker baseline. Update them here when the tracker changes.</p>
      ${eps.map(([e, i]) => `<div class="item"><div class="ibar"><span class="n">EP ${pad(e.n)} · ${e.kind === 'standalone' ? 'STANDALONE' : 'EDU + FILM'}${e.src ? ' · <span class="src">Tracker baseline</span>' : ''}</span></div><div class="frow" style="--cols:3">
        ${fieldHTML('production.episodes.' + i, ['title', 'Title', 'text'], e.title)}${fieldHTML('production.episodes.' + i, ['topic', 'Topic', 'text', 'w2'], e.topic)}
        ${fieldHTML('production.episodes.' + i, ['shootStart', 'Target shoot start', 'date'], e.shootStart)}${fieldHTML('production.episodes.' + i, ['shootEnd', 'Target shoot end', 'date'], e.shootEnd)}${fieldHTML('production.episodes.' + i, ['trackerStatus', 'Tracker status', sel(['Planned', 'For Confirmation', 'Scheduled', 'Completed', 'Rescheduled'].map((x) => [x, x]))], e.trackerStatus)}
        ${fieldHTML('production.episodes.' + i, ['note', 'PM note', 'text', 'wall'], e.note)}</div></div>`).join('')}</div>`;
  }
  if (tab === 'history') {
    const months = Object.keys(STORE.months).sort().reverse();
    return `<div class="dsec"><h3>Reporting months</h3><p class="hint">Every month is kept. Switching months never changes another month's data.</p>
      ${months.map((m) => `<div class="histrow"><b>${esc(monthLabel(m))}<small>${m === STORE.activeMonth ? 'Open now · ' : ''}created ${esc((STORE.months[m].meta.createdAt || '').slice(0, 10))}</small></b>
        ${m !== STORE.activeMonth ? `<button class="ib" data-openmonth="${m}">Open</button>` : '<span class="chip green" style="font-size:12px">Open</span>'}
        ${months.length > 1 ? `<button class="ib del" data-delmonth="${m}">Delete</button>` : ''}</div>`).join('')}
      <div class="frow" style="--cols:2;margin-top:12px"><div class="fld"><label>New reporting month</label><input type="month" id="newMonth" value="${shiftMonth(months[0], 1)}"></div><div class="fld"><label>&nbsp;</label><button class="tbtn primary" data-act="newmonth" style="justify-content:center">Start a new reporting month</button></div></div>
      <p class="note">A new month copies forward milestones, episodes, the calendar, ongoing and pending items, open concerns, open risks, open alerts, open decisions and production preparation. It starts empty for accomplishments, summaries, the look-ahead, outlook, Top 5 and closing — so nothing from last month is presented as new. Carried-over "Actual" ongoing items are re-marked "Pending" until you confirm them.</p></div>
    <div class="dsec"><h3>Save &amp; share</h3>
      <p class="hint">Changes are saved automatically in this browser. To keep a permanent record or share it, download the deck — the file contains the presentation and all monthly data.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="tbtn primary" data-act="download">Download updated deck (.html)</button>
        <button class="tbtn" data-act="export">Export data (.json)</button>
        <button class="tbtn" data-act="import">Import data (.json)</button>
        ${artifactNS ? '<button class="tbtn primary" data-act="publish">Save to the shared deck</button>' : ''}
      </div>
      ${artifactNS ? '<p class="hint" style="margin-top:8px">"Save to the shared deck" publishes a new version that everyone with access to this deck sees.</p>' : ''}</div>
    <div class="dsec"><h3>Baseline data</h3><p class="hint">Items tagged <span class="src">Tracker baseline</span> were imported from the ${esc(r.meta.baseline || 'Master Project Tracker')}. Mark them verified in each section once checked, or hide the tags while presenting.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="tbtn" data-act="togglesrc">${UI.showSrc ? 'Hide' : 'Show'} baseline tags</button><button class="tbtn" data-act="resetbaseline">Reset this month to the tracker baseline</button></div></div>`;
  }
  return '';
}
function openDrawer(tab) {
  UI.drawerTab = tab || UI.drawerTab;
  $('#dtabs').innerHTML = TABS.map(([k, l]) => `<button data-tab="${k}" class="${k === UI.drawerTab ? 'on' : ''}">${esc(l)}</button>`).join('');
  $('#drawerTitle').textContent = monthLabel(R_month()) + ' · ' + (TABS.find((t) => t[0] === UI.drawerTab) || ['', ''])[1];
  $('#dbody').innerHTML = drawerBody(UI.drawerTab);
  $('#drawer').classList.add('show'); $('#scrim').classList.add('show');
  closeModal();
}
function refreshDrawer() { const y = $('#dbody').scrollTop; openDrawer(UI.drawerTab); $('#dbody').scrollTop = y; }
function closeDrawer() { $('#drawer').classList.remove('show'); $('#scrim').classList.remove('show'); }

function onFieldInput(e) {
  const t = e.target;
  if (t.dataset.calfilter) { calEditFilter[t.dataset.calfilter] = t.value; refreshDrawer(); return; }
  const path = t.dataset.path; if (!path) return;
  let v = t.type === 'checkbox' ? t.checked : t.value;
  if (/\.week$/.test(path)) v = +v;
  setPath(R(), path, v);
  if (t.tagName === 'SELECT' && t.closest('.eptable')) t.className = 'v-' + v;
  touch();
}

/* new month / history */
function startNewMonth(ym) {
  if (!/^\d{4}-\d{2}$/.test(ym || '')) { toast('Choose a month first.'); return; }
  if (STORE.months[ym]) { toast(monthLabel(ym) + ' already exists — opened it.'); STORE.activeMonth = ym; touch(); renderEverything(); return; }
  const prev = R();
  const n = clone(prev);
  const [s, e] = monthBounds(ym);
  n.info = { month: ym, period: MONTHS[+ym.slice(5) - 1] + ' ' + 1 + ' – ' + parseIso(e).getDate() + ', ' + ym.slice(0, 4), presentationDate: '', preparedBy: prev.info.preparedBy, note: '' };
  n.overall = { health: prev.overall.health, summary: '' };
  n.construction.accomplishments = [];
  n.construction.summary = ''; n.production.summary = '';
  n.construction.progressAsOf = prev.construction.progressAsOf;
  n.construction.concerns = prev.construction.concerns.filter((x) => isOpen(x.status));
  n.construction.ongoing = prev.construction.ongoing.map((x) => Object.assign(x, { basis: x.basis === 'Actual' ? 'Pending' : x.basis }));
  n.construction.lookahead = [];
  n.construction.mepMeeting = ''; n.construction.mepAttendees = '';
  n.integration.alerts = prev.integration.alerts.filter((x) => isOpen(x.status));
  n.risks = prev.risks.filter((x) => isOpen(x.status));
  n.decisions = prev.decisions.filter((x) => isOpen(x.status));
  n.outlook = { construction: [], production: [], top5: [] };
  n.closing = { accomplishments: [], shared: [], nextSteps: [], commitments: [] };
  n.meta = { createdAt: new Date().toISOString(), baseline: prev.meta.baseline, copiedFrom: prev.info.month };
  STORE.months[ym] = n; STORE.activeMonth = ym;
  touch(); renderEverything(); refreshDrawer();
  toast('Started ' + monthLabel(ym) + '. ' + monthLabel(prev.info.month) + ' is kept in the history.');
}
function renderEverything() { $$('.slide').forEach((s) => (s.dataset.stale = '1')); UI.cal7 = null; UI.cal9 = null; go(UI.slide, { keepBack: true }); }

/* files */
function serialize() { return JSON.stringify(STORE).replace(/</g, '\\u003c'); }
function buildHTML() {
  const open = '<script type="application/json" id="deck-data">';
  const a = SOURCE_HTML.indexOf(open);
  const b = SOURCE_HTML.indexOf('<\/script>', a);
  if (a < 0 || b < 0) throw new Error('Deck source not found');
  return SOURCE_HTML.slice(0, a + open.length) + serialize() + SOURCE_HTML.slice(b);
}
async function download(name, text, type) {
  if (downloadsNS) {
    // Inside the Claude artifact viewer the frame cannot download directly; the platform asks the viewer to confirm.
    try { await downloadsNS.save({ filename: name, data: text }); return true; }
    catch (e) { const c = (e && e.code) || ''; if (c !== 'unavailable' && c !== 'not_granted') { toast(c === 'declined' ? 'Download cancelled.' : 'Could not save the file (' + (c || 'error') + ').'); return false; } }
  }
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return true;
}
async function doDownload() {
  let html;
  try { html = buildHTML(); } catch (e) { toast('Could not build the file: ' + e.message); return; }
  if (await download('Convengers-Bahay-Build_Monthly-Alignment_' + R_month() + '.html', html, 'text/html')) { dirtyFile = false; updateSaveState(); toast('Deck downloaded with all monthly data. Open it in any browser.'); }
}
async function doExport() { if (await download('convengers-monthly-data_' + todayIso() + '.json', JSON.stringify(STORE, null, 1), 'application/json')) toast('Data exported.'); }
function doImport(file) {
  const fr = new FileReader();
  fr.onload = () => {
    try {
      const s = JSON.parse(fr.result);
      if (!s || !s.months) throw new Error('This file is not a Convengers monthly data export.');
      STORE = s; if (!STORE.months[STORE.activeMonth]) STORE.activeMonth = Object.keys(STORE.months).sort().pop();
      touch(); renderEverything(); refreshDrawer(); toast('Imported ' + Object.keys(s.months).length + ' reporting month(s).');
    } catch (e) { toast('Import failed: ' + e.message); }
  };
  fr.readAsText(file);
}
async function doPublish() {
  if (!artifactNS) return;
  try { toast('Saving to the shared deck…'); await artifactNS.publish(buildHTML()); dirtyFile = false; try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ } updateSaveState(); }
  catch (e) {
    const code = (e && (e.code || e.message)) || '';
    toast(/not_granted|not_writer/.test(code) ? 'You can view this deck but not save to it. Use "Download updated deck" instead.' : /conflict/.test(code) ? 'Someone saved a newer version first; the deck will reload to it.' : 'Could not save: ' + code);
  }
}

/* ------------------------------------------------------------------ */
/* 12. Filters popover & slide sorter                                  */
/* ------------------------------------------------------------------ */
function renderFilters() {
  $('#filters').innerHTML = `<h4>Reporting month</h4><div class="fp">${Object.keys(STORE.months).sort().map((m) => `<button data-fmonth="${m}" class="${m === STORE.activeMonth ? 'on' : ''}">${esc(monthLabel(m))}</button>`).join('')}</div>
    <h4>Workstream focus</h4><div class="fp">${['All', 'Construction', 'Production', 'Integrated'].map((w) => `<button data-fws="${w}" class="${UI.ws === w ? 'on' : ''}">${w}</button>`).join('')}</div>
    <h4>Show items by basis</h4><div class="fp">${BASIS.map((b) => `<button data-fbasis="${b}" class="${UI.basis.includes(b) ? 'on' : ''}">${b}</button>`).join('')}</div>
    <h4>Baseline tags</h4><div class="fp"><button data-act="togglesrc" class="${UI.showSrc ? 'on' : ''}">${UI.showSrc ? 'Shown' : 'Hidden'}</button></div>
    <div class="fnote">Basis: <b>Actual</b> = happened · <b>Confirmed</b> = committed date · <b>Projected</b> = planned per schedule · <b>Tentative</b> = not yet confirmed · <b>Pending</b> = awaiting input. Workstream focus dims the other workstream's panels and filters alerts and risks.</div>`;
}
function renderSorter() {
  $('#sorter .sgrid').innerHTML = SLIDES.map((s, i) => `<button data-goto="${i}" class="${i === UI.slide ? 'on' : ''}"><b>${pad(i + 1)}</b><span>${esc(s.title)}</span><small><span class="wsdot ${s.ws === 'O' ? '' : s.ws}" style="${s.ws === 'O' ? 'background:#ecebf5' : ''}"></span>${esc({ O: 'Overview', C: 'Construction', P: 'Production', I: 'Integrated' }[s.ws])}</small></button>`).join('');
}

/* ------------------------------------------------------------------ */
/* 13. Presentation / full screen                                      */
/* ------------------------------------------------------------------ */
let hideT = null;
function setPresent(on) {
  document.body.classList.toggle('present', on);
  if (on) { closeDrawer(); closeModal(); $('#filters').classList.remove('show'); const h = $('#presentHint'); h.classList.add('show'); setTimeout(() => h.classList.remove('show'), 2600); }
  setTimeout(fit, 320);
}
function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) { const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => { setPresent(true); toast('Full screen is blocked here — presentation mode is on instead.'); }); else if (!p) setPresent(true); }
    else document.exitFullscreen();
  } catch (e) { setPresent(true); }
}
document.addEventListener('mousemove', (e) => {
  if (!document.body.classList.contains('present')) return;
  document.body.classList.remove('hidecursor');
  const near = e.clientY < 70 || e.clientY > window.innerHeight - 70;
  document.body.classList.toggle('reveal', near);
  clearTimeout(hideT); hideT = setTimeout(() => document.body.classList.add('hidecursor'), 2500);
});

let toastT = null;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3600); }

/* ------------------------------------------------------------------ */
/* 14. Events                                                          */
/* ------------------------------------------------------------------ */
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-act],[data-goto],[data-go],[data-open],[data-tab],[data-epf],[data-st7],[data-cal],[data-layer],[data-tsf],[data-rarea],[data-rstat],[data-add],[data-del],[data-move],[data-verify],[data-openmonth],[data-delmonth],[data-fmonth],[data-fws],[data-fbasis],[data-mepd],[data-mepsheet],[data-mepzoom]');
  if (!t) {
    if (!e.target.closest('#filters') && !e.target.closest('[data-act=filters]')) $('#filters').classList.remove('show');
    return;
  }
  const d = t.dataset;
  if (t.tagName === 'A') e.preventDefault();
  if (d.act) {
    const a = d.act;
    if (a === 'prev') go(UI.slide - 1); else if (a === 'next') go(UI.slide + 1);
    else if (a === 'back') { const b = UI.back; UI.back = null; go(b); }
    else if (a === 'edit') openDrawer(d.tab);
    else if (a === 'closedrawer') closeDrawer();
    else if (a === 'closemodal') closeModal();
    else if (a === 'present') setPresent(!document.body.classList.contains('present'));
    else if (a === 'fullscreen') toggleFullscreen();
    else if (a === 'filters') { renderFilters(); $('#filters').classList.toggle('show'); }
    else if (a === 'sorter') { renderSorter(); $('#sorter').classList.add('show'); $('#scrim').classList.add('show'); }
    else if (a === 'newmonth') startNewMonth($('#newMonth').value);
    else if (a === 'download') doDownload();
    else if (a === 'export') doExport();
    else if (a === 'import') $('#importFile').click();
    else if (a === 'publish') doPublish();
    else if (a === 'togglesrc') { UI.showSrc = !UI.showSrc; renderChrome(); renderFilters(); if ($('#drawer').classList.contains('show')) refreshDrawer(); }
    else if (a === 'resetbaseline') { if (confirmInline(t, 'Replace this month with the tracker baseline?')) { const m = R_month(); const b = baselineReport(); b.info.month = m; STORE.months[m] = b; touch(); renderEverything(); refreshDrawer(); toast('Reset to the tracker baseline.'); } }
    return;
  }
  if (d.goto != null) { $('#sorter').classList.remove('show'); if (!$('#drawer').classList.contains('show') && !$('#modal').classList.contains('show')) $('#scrim').classList.remove('show'); go(+d.goto, { jump: !!d.jump }); return; }
  if (d.go != null && !e.target.closest('.pencil')) { go(+d.go, { jump: true }); return; }
  if (d.mepzoom) { openSheet(d.mepzoom); return; }
  if (d.mepd) { UI.mepDisc = d.mepd; if (!mepShown().some((x) => x.id === UI.mepSheet)) UI.mepSheet = null; renderSlide(UI.slide); fitBoxes(document.getElementById(SLIDES[UI.slide].id)); return; }
  if (d.mepsheet) { UI.mepSheet = d.mepsheet; renderSlide(UI.slide); return; }
  if (d.open) { openDetail(d.open); return; }
  if (d.tab && t.closest('#dtabs')) { openDrawer(d.tab); return; }
  if (d.epf) { UI.epFilter = d.epf; renderSlide(UI.slide); return; }
  if (d.st7) { const k = d.st7; UI.cal7Status = UI.cal7Status.includes(k) ? UI.cal7Status.filter((x) => x !== k) : UI.cal7Status.concat(k); renderSlide(UI.slide); return; }
  if (d.cal) { const k = 'cal' + d.cal; UI[k] = shiftMonth(UI[k] || nextMonth(), +d.step); renderSlide(UI.slide); return; }
  if (d.layer) { UI.layers9[d.layer] = !UI.layers9[d.layer]; if (!UI.layers9.C && !UI.layers9.P) UI.layers9[d.layer === 'C' ? 'P' : 'C'] = true; renderSlide(UI.slide); return; }
  if (d.tsf) { UI.tsFilter = d.tsf; renderSlide(UI.slide); return; }
  if (d.rarea) { UI.riskArea = UI.riskArea === d.rarea && d.rarea !== 'All' ? 'All' : d.rarea; renderSlide(UI.slide); return; }
  if (d.rstat) { UI.riskStatus = d.rstat; renderSlide(UI.slide); return; }
  if (d.add) { const L = LISTS[d.add]; const arr = getPath(R(), L.path); const item = Object.assign({ id: uid('n') }, L.defaults || {}); L.fields.forEach((f) => { if (!(f[0] in item)) item[f[0]] = f[2] === 'bool' ? false : ''; }); if (d.add === 'calendar') { item.start = monthBounds(UI.cal9 || nextMonth())[0]; calEditFilter = { layer: 'all', month: 'all' }; } arr.push(item); lastAdded = item.id; touch(); refreshDrawer(); const el = $(`#dbody .item[data-id="${CSS.escape(item.id)}"]`); if (el) { el.scrollIntoView({ block: 'center' }); const f = $('input[type=text]', el); if (f) f.focus(); } return; }
  if (d.del) { if (!confirmInline(t, 'Delete?')) return; getPath(R(), d.del).splice(+d.i, 1); touch(); refreshDrawer(); return; }
  if (d.move) { const arr = getPath(R(), d.move); const i = +d.i, j = i + +d.d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; touch(); refreshDrawer(); return; }
  if (d.verify) { const it = getPath(R(), d.verify); if (it) { delete it.src; touch(); refreshDrawer(); } return; }
  if (d.openmonth) { STORE.activeMonth = d.openmonth; touch(); renderEverything(); refreshDrawer(); return; }
  if (d.delmonth) { if (!confirmInline(t, 'Delete ' + monthLabel(d.delmonth) + '?')) return; delete STORE.months[d.delmonth]; if (STORE.activeMonth === d.delmonth) STORE.activeMonth = Object.keys(STORE.months).sort().pop(); touch(); renderEverything(); refreshDrawer(); return; }
  if (d.fmonth) { STORE.activeMonth = d.fmonth; touch(); renderEverything(); renderFilters(); return; }
  if (d.fws) { UI.ws = d.fws; renderEverything(); renderFilters(); return; }
  if (d.fbasis) { const b = d.fbasis; UI.basis = UI.basis.includes(b) ? UI.basis.filter((x) => x !== b) : UI.basis.concat(b); renderEverything(); renderFilters(); return; }
});
/* Two-click confirmation inside the page (browser dialogs can be blocked in embedded viewers). */
function confirmInline(btn, msg) {
  if (btn.dataset.armed) { delete btn.dataset.armed; return true; }
  const old = btn.textContent; btn.dataset.armed = '1'; btn.textContent = msg + ' Click again';
  setTimeout(() => { if (btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = old; } }, 3500);
  return false;
}
$('#scrim').addEventListener('click', () => { closeModal(); closeDrawer(); $('#sorter').classList.remove('show'); });
$('#sorter').addEventListener('click', (e) => { if (e.target.id === 'sorter') { $('#sorter').classList.remove('show'); $('#scrim').classList.remove('show'); } });
$('#dbody').addEventListener('input', onFieldInput);
$('#dbody').addEventListener('change', (e) => { if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox' || e.target.type === 'date') onFieldInput(e); });
$('#monthSel').addEventListener('change', (e) => { STORE.activeMonth = e.target.value; touch(); renderEverything(); });
$('#importFile').addEventListener('change', (e) => { if (e.target.files[0]) doImport(e.target.files[0]); e.target.value = ''; });
$('#stage').addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.go) { e.preventDefault(); go(+e.target.dataset.go, { jump: true }); }
  else if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && (e.target.dataset.mepzoom || e.target.dataset.open)) { e.preventDefault(); e.stopPropagation(); if (e.target.dataset.mepzoom) openSheet(e.target.dataset.mepzoom); else openDetail(e.target.dataset.open); }
});
$('#mepbox').addEventListener('click', (e) => {
  const b = e.target.closest('[data-lb]'); if (!b) return;
  const a = b.dataset.lb;
  if (a === 'close') closeSheet(); else if (a === 'prev') lbStep(-1); else if (a === 'next') lbStep(1);
  else if (a === 'in') lbZoom(1.4); else if (a === 'out') lbZoom(1 / 1.4); else if (a === 'fit') lbFit();
});
$('#mepbox').addEventListener('wheel', (e) => {
  const a = e.target.closest('.lbarea'); if (!a) return;
  e.preventDefault();
  const r = a.getBoundingClientRect();
  lbZoom(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top);
}, { passive: false });
$('#mepbox').addEventListener('pointerdown', (e) => {
  const a = e.target.closest('.lbarea'); if (!a) return;
  LB.drag = { x: e.clientX - LB.x, y: e.clientY - LB.y }; a.setPointerCapture(e.pointerId); a.classList.add('drag');
});
$('#mepbox').addEventListener('pointermove', (e) => { if (!LB.drag) return; LB.x = e.clientX - LB.drag.x; LB.y = e.clientY - LB.drag.y; lbApply(); });
const lbUp = () => { LB.drag = null; const a = $('#mepbox .lbarea'); if (a) a.classList.remove('drag'); };
$('#mepbox').addEventListener('pointerup', lbUp);
$('#mepbox').addEventListener('pointercancel', lbUp);
$('#mepbox').addEventListener('dblclick', (e) => { const a = e.target.closest('.lbarea'); if (!a) return; const r = a.getBoundingClientRect(); lbZoom(2, e.clientX - r.left, e.clientY - r.top); });
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input,textarea,select')) return;
  const k = e.key;
  if ($('#mepbox').classList.contains('show')) {
    if (k === 'Escape') closeSheet(); else if (k === 'ArrowRight' || k === 'PageDown') lbStep(1); else if (k === 'ArrowLeft' || k === 'PageUp') lbStep(-1);
    else if (k === '+' || k === '=') lbZoom(1.4); else if (k === '-' || k === '_') lbZoom(1 / 1.4); else if (k === '0') lbFit();
    e.preventDefault(); return;
  }
  if ($('#drawer').classList.contains('show')) { if (k === 'Escape') closeDrawer(); return; }
  if ($('#modal').classList.contains('show')) { if (k === 'Escape') closeModal(); return; }
  if ($('#sorter').classList.contains('show')) { if (k === 'Escape' || k === 'g' || k === 'G') { $('#sorter').classList.remove('show'); $('#scrim').classList.remove('show'); } return; }
  if (['ArrowRight', 'PageDown', ' '].includes(k)) { e.preventDefault(); go(UI.slide + 1); }
  else if (['ArrowLeft', 'PageUp'].includes(k)) { e.preventDefault(); go(UI.slide - 1); }
  else if (k === 'Home') go(0); else if (k === 'End') go(SLIDES.length - 1);
  else if (k === 'f' || k === 'F') toggleFullscreen();
  else if (k === 'p' || k === 'P') setPresent(!document.body.classList.contains('present'));
  else if (k === 'Escape' && document.body.classList.contains('present')) setPresent(false);
  else if ((k === 'e' || k === 'E') && !document.body.classList.contains('present')) openDrawer();
  else if (k === 'g' || k === 'G') { renderSorter(); $('#sorter').classList.add('show'); $('#scrim').classList.add('show'); }
  else if (k === 'b' || k === 'B') { if (UI.back != null) { const b = UI.back; UI.back = null; go(b); } }
});
// swipe on touch screens
let tx = null;
$('#viewport').addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; }, { passive: true });
$('#viewport').addEventListener('touchend', (e) => { if (tx == null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 60) go(UI.slide + (dx < 0 ? 1 : -1)); tx = null; });
window.addEventListener('resize', () => { fit(); if (LB.id) lbFit(); });
document.addEventListener('fullscreenchange', () => { setPresent(!!document.fullscreenElement); });

/* ------------------------------------------------------------------ */
/* 15. Boot                                                            */
/* ------------------------------------------------------------------ */
$$('img[data-img]').forEach((i) => (i.src = IMG[i.dataset.img]));
$('#favicon').href = IMG.emblem;
loadStore();
SLIDES.forEach((s) => { const el = document.createElement('section'); el.className = 'slide'; el.id = s.id; el.dataset.stale = '1'; $('#stage').appendChild(el); });
const m = /#slide-(\d+)/.exec(location.hash || '');
fit();
go(m ? Math.max(0, Math.min(SLIDES.length - 1, +m[1] - 1)) : 0);
updateSaveState();
dirtyFile = false; updateSaveState();
if (window.claude && typeof window.claude.use === 'function') {
  window.claude.use('artifact').then((ns) => { artifactNS = ns || null; }).catch(() => { artifactNS = null; });
  window.claude.use('downloads').then((ns) => { downloadsNS = ns || null; }).catch(() => { downloadsNS = null; });
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (UI.slide === 9) drawLinks('9'); });
})();
