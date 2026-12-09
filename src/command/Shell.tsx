/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Command Center shell: 12-section navigation, hash routing and module
 * hosting. Existing presentation slides are hosted inside their sections, so
 * nothing from the original dashboard is lost.
 */

import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Presentation,
  ListChecks,
  ChartGantt,
  FileText,
  ChartColumn,
  TriangleAlert,
  Archive as ArchiveIcon,
  Settings as SettingsIcon,
  Package,
  FolderOpen,
  Send,
  ExternalLink,
  ChevronDown,
  UserCog,
  ScrollText,
  Box,
  ShieldCheck,
  ClipboardPen,
  Bell,
  CalendarDays,
  BookOpenText,
  CalendarRange,
  type LucideIcon,
  Link2,
  BookOpen,
} from 'lucide-react';
import { ROLE_LABEL, canOpenModule, landingModule } from '../auth/roles.ts';
import type { UserRole } from '../types/index.ts';
import { Procurement, Manpower } from './Operations.tsx';
import { Documents } from './Documents.tsx';
import { Publishing } from './Publishing.tsx';
import { SummaryReports } from './SummaryReports.tsx';
import { useCommand } from './context.tsx';
import { SectionHeader } from './ui.tsx';
import { CommandCenter } from './CommandCenter.tsx';
import { Tracker } from './Tracker.tsx';
import { Gantt } from './Gantt.tsx';
import { Milestones } from './Milestones.tsx';
import { DeckHost } from './DeckHost.tsx';
import { resolveRoute, type Route } from '../domain/routes.ts';
import { ReportsPage } from './Reports.tsx';
import { Analytics, Forecast } from './Analytics.tsx';
import { AttentionList, IssueLog, Accountability } from './Issues.tsx';
import { Archive } from './Archive.tsx';
import { Settings } from './Settings.tsx';
import { ExecutiveDashboard } from './ExecutiveDashboard.tsx';
import { NotificationsPage, useNotifications } from './Notifications.tsx';
import { CalendarPage } from './CalendarPage.tsx';
import { JourneyManagement } from './JourneyManagement.tsx';
import { RolesPermissions, SyncPanel } from './SystemAdmin.tsx';
import { DailyReports } from './DailyReport.tsx';
import { NarrativeReports } from './Narrative.tsx';
import { ProductionCalendarAdmin } from './ProductionCalendarAdmin.tsx';
import { AlignmentView } from './ScheduleAlignment.tsx';
import { ProductionAlignmentAdmin, ProductionPortalSync } from './ProductionAlignmentAdmin.tsx';
import { EducationalContent } from './EducationalContent.tsx';

export type SlideKey = 'overview' | 'upcoming' | 'gf' | '2f' | '3f' | 'pours' | 'production' | 'episodes' | 'master' | 'methodology' | 'watch' | 'notes';

export interface Tab {
  id: string;
  label: string;
  slide?: SlideKey;
  /** Permission needed for this tab when it differs from its section's (see roles.ts). */
  module?: string;
}
export interface Section {
  id: string;
  num: string;
  group?: string;
  icon?: LucideIcon;
  label: string;
  title: string;
  sub: string;
  tabs?: Tab[];
}

const RAW_SECTIONS: Section[] = [
  {
    id: 'command',
    num: '01',
    label: 'Dashboard',
    title: 'Dashboard',
    sub: 'Where the project stands today — health, progress vs plan, current operations, milestones and production alignment — with the executive views of the same records.',
    tabs: [
      { id: 'overview', label: 'Command Center' },
      { id: 'executive', label: 'Executive overview', module: 'executive' },
      { id: 'health', label: 'Project health', module: 'executive' },
      { id: 'milestones', label: 'Milestone analysis', module: 'executive' },
      { id: 'team', label: 'Team / contractor performance', module: 'executive' },
    ],
  },
  {
    id: 'notifications',
    num: '00',
    label: 'Notifications',
    title: 'Notifications',
    sub: 'Daily Construction Reports for approval, updated or reviewed reports and missing reports, then overdue and upcoming targets, missing owners, blocked items, recent changes, pending verifications, handover and new documents — derived from the project records.',
  },
  {
    id: 'tracker',
    num: '03',
    label: 'Master Project Tracker',
    title: 'Master Project Tracker',
    sub: 'One register of every activity — construction scopes, concrete pours, milestones, production shoots and added activities — from the central project database, with milestone monitoring.',
    tabs: [
      { id: 'register', label: 'Activity register' },
      { id: 'milestones', label: 'Milestone monitoring', module: 'milestones' },
    ],
  },
  {
    id: 'timeline',
    num: '06',
    label: 'Gantt & Timeline',
    title: 'Master Gantt & Timeline',
    sub: 'Monthly, weekly and daily timeline synchronized with the master tracker. Baseline vs current vs actual, milestones, delays and critical path.',
  },
  {
    id: 'calendar',
    num: '00',
    label: 'Project Calendar',
    title: 'Project Calendar',
    sub: 'Milestones, construction targets, concrete pours, production dates, inspections, deliveries, manpower, handover and calendar entries — with the 60-day forecast.',
    tabs: [
      { id: 'agenda', label: 'Agenda · 60-day forecast' },
      { id: 'month', label: 'Month' },
      { id: 'week', label: 'Week' },
      { id: 'day', label: 'Day' },
      { id: 'manpower', label: 'Manpower & deliveries', module: 'construction' },
    ],
  },
  {
    id: 'site',
    num: '00',
    label: 'Daily Construction Report',
    title: 'Daily Construction Report',
    sub: 'Report the day on site: accomplishments, manpower, materials, equipment, site conditions and photographs stored in Google Drive. Reports are reviewed before approval.',
    tabs: [
      { id: 'new', label: 'New Report' },
      { id: 'history', label: 'Report History' },
    ],
  },
  {
    id: 'procurement',
    num: '00',
    label: 'Procurement & Materials',
    title: 'Procurement & Materials',
    sub: 'Material requirements, procurement status, suppliers, purchase and delivery schedules, pending orders, received materials and delayed deliveries.',
  },
  {
    id: 'prodcal',
    num: '00',
    label: 'Production & Content Calendar',
    title: 'CONVENGERS Production & Content Calendar',
    sub: 'Content shoots, talent availability, production meetings, rehearsals, content deadlines and announcements — production planning only. Construction milestones appear only as construction-related production alerts.',
    tabs: [
      { id: 'calendar', label: 'Calendar' },
      { id: 'schedule', label: 'Manage Events' },
      { id: 'talent', label: 'Talent & Availability' },
      { id: 'proposals', label: 'Proposals' },
      { id: 'log', label: 'Change Log' },
    ],
  },
  {
    id: 'palign',
    num: '05',
    label: 'Production Alignment',
    title: 'Production Alignment & Educational Shoot Calendar',
    sub: 'Connecting construction milestones, educational episodes and production schedules: classification, construction links, cast availability, team assignments, readiness, approvals and alerts. Episode records and characters are managed here. Publish it to the client portal for stakeholders.',
    tabs: [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'episodes', label: 'Episodes' },
      { id: 'shoots', label: 'Shoots vs construction' },
      { id: 'history', label: 'Revision History' },
    ],
  },
  {
    id: 'edu',
    num: '05',
    label: 'Educational Content',
    title: 'Educational Content Episodes — Time-Sensitive',
    sub: 'Episodes 1–24: topics, construction dependencies, shooting windows, readiness and clarifications. Construction progress triggers production awareness.',
    tabs: [
      { id: 'overview', label: 'Episode Overview' },
      { id: 'manage', label: 'Episode Management' },
      { id: 'time', label: 'Time-Sensitive Episodes' },
      { id: 'readiness', label: 'Production Readiness' },
      { id: 'calendar', label: 'Shoot Timeline' },
      { id: 'pending', label: 'Pending Topics & Clarifications' },
    ],
  },
  {
    id: 'analytics',
    num: '09',
    label: 'Performance & Forecast',
    title: 'Performance & Forecast',
    sub: 'Planned vs actual progress, trends, workstreams, milestones and schedule performance, with forecast completion, schedule risks and the next-month outlook.',
    tabs: [
      { id: 'performance', label: 'Project performance' },
      { id: 'forecast', label: 'Forecast & outlook', module: 'schedule' },
    ],
  },
  {
    id: 'issues',
    num: '10',
    label: 'Issues & Accountability',
    title: 'Issues & Accountability',
    sub: 'Items requiring attention, the issues, risks and decisions log, and ownership of every task.',
    tabs: [
      { id: 'attention', label: 'Items Requiring Attention' },
      { id: 'log', label: 'Issues, risks & decisions' },
      { id: 'owners', label: 'Accountability' },
    ],
  },
  {
    id: 'reports',
    num: '08',
    label: 'Weekly & Monthly Reports',
    title: 'Weekly & Monthly Reports',
    sub: 'Data-driven reports consolidated from the master project database. Edit the narrative, approve to lock, export to PDF, CSV or JSON.',
    tabs: [
      { id: 'weekly', label: 'Weekly report' },
      { id: 'monthly', label: 'Monthly report' },
      { id: 'summary', label: 'Summary reports' },
    ],
  },
  {
    id: 'narrative',
    num: '00',
    label: 'Narrative Reports',
    title: 'Automated Narrative Reports',
    sub: 'Daily, weekly, monthly, milestone, activity, status and project summary narratives written from the recorded project data. Review, edit, approve, and export to PDF or Word.',
    tabs: [
      { id: 'generate', label: 'Generate' },
      { id: 'archive', label: 'Report Archive' },
      { id: 'schedule', label: 'Schedule' },
    ],
  },
  {
    id: 'documents',
    num: '00',
    label: 'Document Repository',
    title: 'Internal Document Repository',
    sub: 'Site reports, weekly and monthly reports, meeting minutes, construction documents, drawings, procurement records, approvals and attachments.',
  },
  {
    id: 'archive',
    num: '11',
    label: 'Project Records Archive',
    title: 'Project Records Archive',
    sub: 'Historical weekly and monthly reports by year and month, plus progress snapshot history.',
  },
  {
    id: 'overview',
    num: '02',
    label: 'Project Presentation',
    title: 'Project Presentation',
    sub: 'The established Convengers presentation slides — executive overview, the full deck (upcoming activities, floor scopes, concrete pours, production calendar, episodes and master timeline), methodology, watch items and schedule notes.',
    tabs: [
      { id: 'slide', label: 'Executive overview', slide: 'overview' },
      { id: 'deck', label: 'Full presentation deck' },
      { id: 'methodology', label: 'Structural methodology', slide: 'methodology' },
      { id: 'watch', label: 'Watch items & holidays', slide: 'watch' },
      { id: 'notes', label: 'Schedule notes', slide: 'notes' },
    ],
  },
  {
    id: 'publishing',
    num: '00',
    label: 'Client Portal Management',
    title: 'Client Portal Management',
    sub: 'Prepare, review, approve and publish client-safe information to the Executive & Client Portal. Only published items are visible to external users.',
    tabs: [
      { id: 'overview', label: 'Overview' },
      { id: 'snapshot', label: 'Project Status Updates' },
      { id: 'considerations', label: 'Updates & Announcements' },
      { id: 'gallery', label: 'Progress Gallery' },
      { id: 'documents', label: 'Documents' },
      { id: 'reports', label: 'Reports' },
    ],
  },
  {
    id: 'journey',
    num: '00',
    label: '3D Construction Journey',
    title: '3D Construction Journey Management',
    sub: 'Configure the construction stages clients see: names, order, descriptions, illustrations and linked activities. Progress is calculated from the Master Project Tracker.',
  },
  {
    id: 'roles',
    num: '00',
    label: 'Roles & Permissions',
    title: 'Roles & Permissions',
    sub: 'What each role can see and do. Access is enforced by the database security rules, not only by the interface.',
  },
  {
    id: 'settings',
    num: '12',
    label: 'Data & Settings',
    title: 'Data & Settings',
    sub: 'Storage, backup and recovery, baseline, data health, database synchronization, printing and administration.',
    tabs: [
      { id: 'data', label: 'Data & settings' },
      { id: 'sync', label: 'Database synchronization', module: 'sync' },
    ],
  },
];

/** Navigation order and grouping (numbers follow this order). */
const ORDER: [string, string][] = [
  ['command', 'Overview'],
  ['notifications', 'Overview'],
  ['tracker', 'Construction'],
  ['timeline', 'Construction'],
  ['calendar', 'Construction'],
  ['site', 'Construction'],
  ['procurement', 'Construction'],
  ['prodcal', 'Production'],
  ['palign', 'Production'],
  ['edu', 'Production'],
  ['analytics', 'Monitoring'],
  ['issues', 'Monitoring'],
  ['reports', 'Reports & Documents'],
  ['narrative', 'Reports & Documents'],
  ['documents', 'Reports & Documents'],
  ['archive', 'Reports & Documents'],
  ['overview', 'Reports & Documents'],
  ['publishing', 'Client Experience'],
  ['journey', 'Client Experience'],
  ['roles', 'System Administration'],
  ['settings', 'System Administration'],
];

export const NAV_GROUPS = ['Overview', 'Construction', 'Production', 'Monitoring', 'Reports & Documents', 'Client Experience', 'System Administration'];

export const SECTIONS: Section[] = ORDER.map(([id, group], idx) => {
  const sec = RAW_SECTIONS.find((x) => x.id === id)!;
  return { ...sec, group, num: String(idx + 1).padStart(2, '0') };
});

/** Tabs of a section this role may open (a tab can require its own permission). */
export function tabsFor(role: UserRole, s: Section): Tab[] | undefined {
  return s.tabs?.filter((t) => canOpenModule(role, t.module || s.id));
}

/** A section is reachable when the role may open it (or, for tabbed sections, at least one of its tabs). */
export function canOpenSection(role: UserRole, s: Section): boolean {
  return s.tabs ? (tabsFor(role, s) || []).length > 0 : canOpenModule(role, s.id);
}

const ICONS: Record<string, LucideIcon> = {
  command: LayoutDashboard,
  overview: Presentation,
  tracker: ListChecks,
  timeline: ChartGantt,
  reports: FileText,
  analytics: ChartColumn,
  issues: TriangleAlert,
  archive: ArchiveIcon,
  settings: SettingsIcon,
  procurement: Package,
  documents: FolderOpen,
  publishing: Send,
  notifications: Bell,
  calendar: CalendarDays,
  journey: Box,
  roles: ShieldCheck,
  site: ClipboardPen,
  narrative: BookOpenText,
  prodcal: CalendarRange,
  palign: Link2,
  edu: BookOpen,
};

export function parseRoute(hash: string): Route {
  return resolveRoute(hash, SECTIONS.map((s) => s.id));
}

export function useHashRoute() {
  const [route, setRoute] = useState(() => parseRoute(typeof window !== 'undefined' ? window.location.hash : ''));
  useEffect(() => {
    const on = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}


/** Renders a module (shared by the desktop shell and the phone shell). */
export function renderSectionBody(
  section: Section,
  tab: Tab | undefined,
  route: { section: string; tab?: string; param?: string },
  renderSlide: (k: SlideKey) => React.ReactNode,
  renderDeck: () => React.ReactNode
): React.ReactNode {
    if (tab?.slide) return <div className="cv-slidehost">{renderSlide(tab.slide)}</div>;
    switch (section.id) {
      case 'command':
        return !tab || tab.id === 'overview' ? <CommandCenter /> : <ExecutiveDashboard key={tab.id} tab={tab.id} />;
      case 'notifications':
        return <NotificationsPage />;
      case 'calendar':
        return tab?.id === 'manpower' ? <Manpower /> : <CalendarPage view={tab?.id} param={route.param} />;
      case 'overview':
        return <DeckHost focus={route.param}>{renderDeck()}</DeckHost>;
      case 'tracker':
        return tab?.id === 'milestones' ? <Milestones /> : <Tracker />;
      case 'procurement':
        return <Procurement />;
      case 'documents':
        return <Documents />;
      case 'publishing':
        return <Publishing tab={tab?.id} />;
      case 'timeline':
        return <Gantt />;
      case 'reports':
        return tab?.id === 'summary' ? <SummaryReports /> : <ReportsPage key={tab?.id} type={tab?.id === 'monthly' ? 'monthly' : 'weekly'} />;
      case 'analytics':
        return tab?.id === 'forecast' ? <Forecast /> : <Analytics />;
      case 'journey':
        return <JourneyManagement />;
      case 'roles':
        return <RolesPermissions />;
      case 'site':
        return <DailyReports key={tab?.id} tab={tab?.id} />;
      case 'prodcal':
        return <ProductionCalendarAdmin key={tab?.id} tab={tab?.id} />;
      case 'edu':
        return <EducationalContent key={tab?.id} tab={tab?.id} param={route.param} />;
      case 'palign':
        if (tab?.id === 'shoots') return <AlignmentView />;
        return <ProductionAlignmentAdmin key={tab?.id} tab={tab?.id} param={route.param} />;
      case 'narrative':
        return <NarrativeReports key={`${tab?.id}:${route.param || ''}`} tab={tab?.id} param={route.param} />;
      case 'issues':
        return tab?.id === 'log' ? <IssueLog /> : tab?.id === 'owners' ? <Accountability /> : <AttentionList />;
      case 'archive':
        return <Archive />;
      case 'settings':
        return tab?.id === 'sync' ? <SyncPanel /> : <Settings />;
      default:
        return <CommandCenter />;
    }
}

export function resolveSection(route: { section: string; tab?: string }, role?: UserRole): { section: Section; tab?: Tab; tabs?: Tab[] } {
  const section = SECTIONS.find((s) => s.id === route.section) || SECTIONS[0];
  const tabs = role ? tabsFor(role, section) : section.tabs;
  const tab = tabs ? tabs.find((t) => t.id === route.tab) || tabs[0] : undefined;
  return { section, tab, tabs };
}

export const Shell: React.FC<{ renderSlide: (k: SlideKey) => React.ReactNode; renderDeck: () => React.ReactNode }> = ({ renderSlide, renderDeck }) => {
  const { route, actions, attention, user, metrics, isAdmin, dataSync } = useCommand();
  const [navOpen, setNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('convengers_nav_collapsed') || '{}');
    } catch {
      return {};
    }
  });
  const toggleGroup = (g: string) =>
    setCollapsed((c) => {
      const n = { ...c, [g]: !c[g] };
      try {
        localStorage.setItem('convengers_nav_collapsed', JSON.stringify(n));
      } catch {
        // per-device convenience only
      }
      return n;
    });
  // Modules available to this role (navigation level; data is protected server-side)
  const visible = SECTIONS.filter((s) => canOpenSection(user.role, s));
  const allowed = visible.some((s) => s.id === route.section);
  const home = landingModule(user.role);
  const section = (allowed ? SECTIONS.find((s) => s.id === route.section) : undefined) || SECTIONS.find((s) => s.id === home) || visible[0] || SECTIONS[0];

  useEffect(() => {
    if (!allowed) {
      window.location.replace(`#/${home}`);
      return;
    }
    // Unknown, moved or merged module in the address (e.g. an old bookmark) → show its real address
    const raw = window.location.hash.replace(/^#\/?/, '');
    const canonical = [route.section, route.tab, route.param].filter(Boolean).join('/');
    // `portal` belongs to the client portal (Root switches interfaces) — never redirect it
    if (raw && raw.split('/')[0] !== 'portal' && raw !== canonical) window.location.replace(`#/${canonical}`);
  }, [allowed, home, route]);
  const tabs = tabsFor(user.role, section);
  const tab = tabs ? tabs.find((t) => t.id === route.tab) || tabs[0] : undefined;

  useEffect(() => {
    setNavOpen(false);
    window.scrollTo({ top: 0 });
  }, [route.section, route.tab]);

  const critical = attention.filter((a) => a.severity === 'critical').length;
  const { unread } = useNotifications();

  const body = renderSectionBody(section, tab, route, renderSlide, renderDeck);

  return (
    <div className={`cv-shell ${navOpen ? 'nav-open' : ''}`}>
      <div className="cv-backdrop" onClick={() => setNavOpen(false)} />
      <nav className="cv-sidebar" aria-label="Command Center sections">
        <div className="cv-side-title">Master Project Tracker</div>
        {NAV_GROUPS.map((g) => {
          const items = visible.filter((s) => s.group === g);
          const extras =
            g === 'Client Experience'
              ? [{ id: 'portal-preview', label: 'Client Portal Preview', icon: ExternalLink, href: '#/portal/overview' }]
              : g === 'System Administration' && isAdmin
                ? [
                    { id: 'users', label: 'User Management', icon: UserCog, onClick: actions.openAdminPanel },
                    { id: 'audit', label: 'Audit Logs', icon: ScrollText, onClick: actions.openAuditLogs },
                  ]
                : [];
          if (!items.length && !extras.length) return null;
          const hasActive = items.some((s) => s.id === section.id);
          const isOpen = hasActive || !collapsed[g];
          return (
            <div key={g} className={`cv-navgrp ${isOpen ? 'open' : ''}`}>
              <button type="button" className="cv-side-group cv-navgrp-h" aria-expanded={isOpen} onClick={() => !hasActive && toggleGroup(g)}>
                <span>{g}</span>
                <ChevronDown size={14} aria-hidden className="cv-navgrp-chev" />
              </button>
              {isOpen && (
                <div className="cv-navgrp-b">
                  {items.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`cv-nav-btn ${s.id === section.id ? 'on' : ''}`}
                      onClick={() => actions.navigate(s.id)}
                      aria-current={s.id === section.id ? 'page' : undefined}
                    >
                      {ICONS[s.id] ? React.createElement(ICONS[s.id], { size: 18, strokeWidth: 1.9, className: 'cv-nav-ico', 'aria-hidden': true }) : null}
                      <span className="cv-nav-label">{s.label}</span>
                      {s.id === 'issues' && critical > 0 && <span className="cv-nav-badge" title="Critical attention items">{critical}</span>}
                      {s.id === 'notifications' && unread > 0 && <span className="cv-nav-badge" title="Unread notifications">{unread > 99 ? '99+' : unread}</span>}
                      {s.id === 'sync' && dataSync.state !== 'live' && <span className="cv-nav-badge warn" title="Not synced">!</span>}
                    </button>
                  ))}
                  {extras.map((x) =>
                    'href' in x ? (
                      <a key={x.id} className="cv-nav-btn cv-portal-link" href={x.href}>
                        <x.icon size={18} strokeWidth={1.9} className="cv-nav-ico" aria-hidden />
                        <span className="cv-nav-label">{x.label}</span>
                      </a>
                    ) : (
                      <button key={x.id} type="button" className="cv-nav-btn" onClick={x.onClick}>
                        <x.icon size={18} strokeWidth={1.9} className="cv-nav-ico" aria-hidden />
                        <span className="cv-nav-label">{x.label}</span>
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          );
        })}
        <div className="cv-side-foot">
          <div>
            Health: <b>{metrics.health}</b> · {metrics.actualPct}% actual
          </div>
          <div>
            {user.name} · {ROLE_LABEL[user.role]}
          </div>
          <div>www.ConvengersAssemble.com</div>
        </div>
      </nav>
      <ProductionPortalSync />
      <main className="cv-main" id="cv-main">
        <SectionHeader num={section.num} title={section.title} sub={section.sub} onMenu={() => setNavOpen(true)} />
        {tabs && tabs.length > 1 && (
          <div className="cv-tabs" role="tablist">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={t.id === tab?.id}
                className={`cv-tab ${t.id === tab?.id ? 'on' : ''}`}
                onClick={() => actions.navigate(`${section.id}/${t.id}`)}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
        {body}
      </main>
    </div>
  );
};
