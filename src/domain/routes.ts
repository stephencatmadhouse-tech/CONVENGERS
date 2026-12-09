/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Command Center addresses (#/section/tab/param) and the redirects for
 * sections and tabs that were merged into others.
 */

export interface Route {
  section: string;
  tab?: string;
  param?: string;
}

/**
 * Addresses of sections and tabs that were merged into others. Old bookmarks
 * and links keep working: they open the section that now holds the feature.
 * Old slide tabs open the full presentation deck at that slide.
 */
export const SLIDE_TABS: Record<string, string> = {
  'tracker/board': 'upcoming',
  'construction/gf': 'gf',
  'construction/2f': '2f',
  'construction/3f': '3f',
  'construction/pours': 'pours',
  'production/calendar': 'production',
  'timeline/master': 'master',
};
export const REDIRECTS: Record<string, string> = {
  executive: 'command/executive',
  'executive/overview': 'command/executive',
  'executive/health': 'command/health',
  'executive/milestones': 'command/milestones',
  'executive/team': 'command/team',
  'executive/forecast': 'calendar/agenda',
  construction: 'calendar/month',
  'construction/calendar': 'calendar/month',
  'construction/manpower': 'calendar/manpower',
  production: 'prodcal/calendar',
  'production/episodes': 'palign/episodes',
  'production/alignment': 'palign/shoots',
  milestones: 'tracker/milestones',
  schedule: 'analytics/forecast',
  'schedule/forecast': 'analytics/forecast',
  'schedule/alignment': 'palign/shoots',
  sync: 'settings/sync',
  reports: 'narrative/generate',
  'reports/weekly': 'narrative/generate',
  'reports/monthly': 'narrative/generate',
  'reports/summary': 'narrative/summary',
  archive: 'narrative/archive',
};

export function resolveRoute(hash: string, sections: string[]): Route {
  const h = hash.replace(/^#\/?/, '');
  const [section, tab, ...rest] = h.split('/');
  const param = rest.join('/') || undefined;
  const two = tab ? `${section}/${tab}` : section;
  if (SLIDE_TABS[two]) return { section: 'overview', tab: 'deck', param: SLIDE_TABS[two] };
  // A report in the earlier Weekly & Monthly Reports format opens read-only in the Report Archive
  const legacyId = /^id=([WM]-[0-9-]+)$/.exec(param || '');
  if (section === 'reports' && (tab === 'weekly' || tab === 'monthly') && legacyId) return { section: 'narrative', tab: 'archive', param: `legacy=${legacyId[1]}` };
  const known = sections.includes(section);
  // A section/tab match keeps the parameters; a section-only match (removed section) drops its old tab
  const to = REDIRECTS[two] || (!known ? REDIRECTS[section] : undefined);
  if (to) {
    const [s2, t2] = to.split('/');
    return { section: s2, tab: t2, param: REDIRECTS[two] ? param : undefined };
  }
  if (!known) return { section: 'command' };
  return { section, tab: tab || undefined, param };
}

