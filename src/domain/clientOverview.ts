/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client home: both workstreams at a glance (construction + production).
 * Built only from published records (the status snapshot and the published
 * production record); nothing here is estimated.
 */

import type { PortalSnapshot } from './portal.ts';
import { castAnnouncements, type PortalProduction } from './productionAlignment.ts';
import { addDays } from './dates.ts';

export interface ComingItem {
  date: string;
  end?: string;
  stream: 'construction' | 'production';
  kind: 'Milestone' | 'Work starts' | 'Shoot';
  title: string;
  detail?: string;
  /** Not yet a committed date (tentative shoot, or a target / projected construction date). */
  tentative: boolean;
}

/** What is coming up in the next `days` days across both workstreams, soonest first. */
export function comingUp(snap: PortalSnapshot | undefined, prod: PortalProduction | undefined, today: string, days = 45, limit = 8): ComingItem[] {
  const horizon = addDays(today, days);
  const out: ComingItem[] = [];
  if (snap) {
    for (const m of snap.milestones) {
      if (m.status === 'Completed' || !m.target || m.target < today || m.target > horizon) continue;
      out.push({ date: m.target, stream: 'construction', kind: 'Milestone', title: m.label, tentative: m.commitment !== 'Confirmed' });
    }
    for (const a of snap.activities || []) {
      if (a.status === 'Completed' || !a.start || a.start < today || a.start > horizon || a.progress > 0) continue;
      out.push({ date: a.start, end: a.finish, stream: 'construction', kind: 'Work starts', title: a.name, detail: a.category, tentative: a.commitment !== 'Confirmed' });
    }
  }
  if (prod) {
    for (const s of castAnnouncements(prod, days)) {
      if (s.start < today) continue;
      out.push({
        date: s.start,
        end: s.end,
        stream: 'production',
        kind: 'Shoot',
        title: `${s.episode.code} — ${s.episode.title}`,
        ...(s.cast.length ? { detail: s.cast.map((c) => c.name).join(', ') } : {}),
        tentative: !s.confirmed,
      });
    }
  }
  // both workstreams always appear: half the list each, the rest filled from whichever has more
  const byDate = (a: ComingItem, b: ComingItem) => a.date.localeCompare(b.date) || (a.stream === b.stream ? 0 : a.stream === 'construction' ? -1 : 1);
  const con = out.filter((x) => x.stream === 'construction').sort(byDate);
  const pro = out.filter((x) => x.stream === 'production').sort(byDate);
  const half = Math.ceil(limit / 2);
  const nCon = Math.min(con.length, Math.max(half, limit - pro.length));
  const nPro = Math.min(pro.length, limit - nCon);
  return [...con.slice(0, nCon), ...pro.slice(0, nPro)].sort(byDate);
}

/** Production workstream summary for the client home. */
export function productionSummary(prod: PortalProduction | undefined, today: string) {
  if (!prod) return null;
  const eps = prod.episodes;
  const completed = eps.filter((e) => e.status === 'Completed').length;
  const upcoming = castAnnouncements(prod, 60);
  const confirmed = upcoming.filter((u) => u.confirmed).length;
  const next = upcoming.find((u) => u.start >= today) || upcoming[0];
  const released = (prod.edu || []).filter((e) => e.library?.status === 'Published').length;
  return { total: eps.length, completed, upcoming: upcoming.length, confirmed, next, released };
}
