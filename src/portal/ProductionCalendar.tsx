/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client portal — CONVENGERS PRODUCTION & CONTENT CALENDAR.
 *   Signed-in stakeholders, owners, executives and talent: the published production copy
 *   (episode shoots, characters, actors, availability, construction-related production alerts).
 *   Actors / actresses additionally see their own schedule and confirm their availability.
 *   Public visitors: published production events only (no people).
 * Construction activities are never shown here.
 */

import React, { useMemo } from 'react';
import type { PortalRecord } from '../domain/portal.ts';
import type { PortalProduction } from '../domain/productionAlignment.ts';
import { productionCategoryOf, CATEGORY, type PortalEventContent } from '../domain/productionCalendar.ts';
import { calendarItems, type CCEvent } from '../domain/contentCalendar.ts';
import { ContentCalendar, guestProduction, type CCActions, type CCViewer } from './ContentCalendar.tsx';
import { useStore } from '../firebase/useStore.ts';
import { availabilityStore, productionPortalStore, talentStores } from '../firebase/opsStores.ts';
import { audienceOf } from '../auth/roles.ts';
import type { AvailabilityResponse, User } from '../types/index.ts';
import { fmtDate, todayIso } from '../domain/dates.ts';

/** Published event copies → production events (construction-related entries dropped). */
export function publicEvents(events: PortalRecord[]): CCEvent[] {
  return events
    .filter((r) => r.kind === 'event' && r.content?.start)
    .map((r) => {
      const c = r.content as PortalEventContent;
      const category = productionCategoryOf({ category: c.category, type: 'Other' });
      if (!category) return null;
      return {
        id: c.eventId || r.id,
        title: c.title,
        category,
        ...(c.subcategory ? { sub: c.subcategory } : {}),
        ...(c.description ? { description: c.description } : {}),
        start: c.start,
        end: c.end || c.start,
        ...(c.startTime ? { startTime: c.startTime } : {}),
        ...(c.endTime ? { endTime: c.endTime } : {}),
        ...(c.location ? { location: c.location } : {}),
        status: c.status,
        characters: [],
        photos: c.photos || [],
        attachments: c.attachments || [],
        ...(c.update ? { update: c.update } : {}),
        history: [],
      } as CCEvent;
    })
    .filter((e): e is CCEvent => !!e);
}

/** The published production copy for signed-in users (owner / executive / internal already load every portal record). */
function useProductionRecord(signedIn: boolean, fullItems?: PortalRecord[]): { rec?: PortalRecord; loaded: boolean } {
  const own = useStore(productionPortalStore, signedIn && !fullItems);
  const rec = (fullItems || own.items).filter((r) => r.kind === 'production').sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  return { rec, loaded: !!fullItems || own.loaded };
}

export const CalendarPage: React.FC<{ events: PortalRecord[]; user: User; fullItems?: PortalRecord[]; onLogin?: () => void }> = ({ events, user, fullItems, onLogin }) => {
  const audience = audienceOf(user);
  const signedIn = audience === 'external' || audience === 'internal';
  const { rec } = useProductionRecord(true, fullItems);
  const isTalent = user.role === 'talent' && audience === 'external' && !!user.email;
  const stores = useMemo(() => (isTalent ? talentStores(user.email) : null), [isTalent, user.email]);
  const myChars = useStore((stores ? stores.characters : availabilityStore) as any, !!stores);
  const myAnswers = useStore((stores ? stores.answers : availabilityStore) as any, !!stores);
  const pub = useMemo(() => publicEvents(events), [events]);
  const prod = rec?.content as PortalProduction | undefined;
  // signed in: the published production copy (fall back to published events until it exists)
  // the published event copies carry the "added / rescheduled / cancelled" indicators: merge them in
  const pubById = new Map(pub.map((e) => [e.id, e]));
  const data: PortalProduction = prod?.calendar
    ? { ...prod, calendar: { ...prod.calendar, events: prod.calendar.events.map((ev) => (pubById.get(ev.id)?.update ? { ...ev, update: pubById.get(ev.id)!.update } : ev)) } }
    : prod
      ? { ...prod, calendar: { events: pub, cast: [], responses: [], reminderDays: [7, 3, 1, 0] } }
      : guestProduction(pub);
  const viewer: CCViewer = {
    mode: signedIn || prod?.calendar ? 'portal' : 'guest',
    ...(isTalent
      ? {
          myCharacters: (myChars.items as any[]).map((c) => ({ id: c.id, name: c.name, ...(c.actor ? { actor: c.actor } : {}) })),
          myAnswers: myAnswers.items as AvailabilityResponse[],
        }
      : {}),
  };
  const actions: CCActions = isTalent
    ? {
        onAvailability: async (item, characterId, status, note, range) => {
          const targetType: AvailabilityResponse['targetType'] = item ? (item.source === 'episode' ? 'episode' : 'event') : 'dates';
          const targetId = item ? item.ref : `U-${Date.now().toString(36)}`;
          const id = `${characterId}__${targetId}`;
          const prev = (myAnswers.items as AvailabilityResponse[]).find((a) => a.id === id);
          const at = new Date().toISOString();
          const next: AvailabilityResponse = {
            id,
            characterId,
            targetType,
            targetId,
            status,
            by: user.name,
            byEmail: user.email.toLowerCase(),
            at,
            ...(note ? { note } : {}),
            ...(range ? { start: range.start, end: range.end } : {}),
            history: [...(prev?.history || []), ...(prev ? [{ at: prev.at, status: prev.status, by: prev.by, ...(prev.note ? { note: prev.note } : {}), ...(prev.start ? { start: prev.start } : {}), ...(prev.end ? { end: prev.end } : {}) }] : [])],
          };
          const where = await availabilityStore.put(next);
          if (where === 'local') alert('Your answer could not reach the shared database and is saved on this device only. Please try again later.');
        },
      }
    : {};
  return (
    <div className="cx">
      <ContentCalendar
        data={data}
        viewer={viewer}
        actions={actions}
        note={rec ? `Published by the production team · updated ${new Date(rec.publishedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}` : undefined}
        signInHint={
          !signedIn ? (
            <div className="cc-card cc-hint">
              <b>Cast members:</b> sign in to see your own schedule and confirm your availability.
              {onLogin && audience === 'guest' && (
                <button type="button" className="cc-btn sm primary" onClick={onLogin}>
                  Sign in
                </button>
              )}
            </div>
          ) : isTalent && !myChars.items.length && myChars.loaded ? (
            <div className="cc-card cc-hint">
              Your account is not yet linked to a CONVENGERS character. Ask the production team to add your sign-in email to your character so you can confirm your availability.
            </div>
          ) : undefined
        }
      />
    </div>
  );
};

/** Compact "Coming up" list for the portal home pages (next 3 production activities). */
export const UpcomingSchedule: React.FC<{ events?: PortalRecord[]; snap?: unknown; go: (t: string) => void; className?: string }> = ({ events, go, className }) => {
  const today = todayIso();
  const list = useMemo(
    () =>
      calendarItems(guestProduction(publicEvents(events || [])))
        .filter((i) => i.end >= today && i.status !== 'Cancelled' && i.status !== 'Completed')
        .slice(0, 3),
    [events, today]
  );
  const changes = list.filter((i) => i.update && i.update.kind !== 'Added').length;
  return (
    <section className={`pc-mini ${className || ''}`} aria-label="Upcoming production schedule">
      <div className="pc-mini-h">
        <h2>Upcoming production</h2>
        {changes > 0 && <span className="pc-upd rescheduled">{changes} schedule {changes === 1 ? 'update' : 'updates'}</span>}
        <button type="button" className="pc-link" onClick={() => go('calendar')}>
          Production & Content Calendar
        </button>
      </div>
      {list.length ? (
        <ul>
          {list.map((e) => (
            <li key={e.id} style={{ ['--c' as any]: CATEGORY[e.category].color }}>
              <span className="pc-mini-d">{e.start <= today ? 'Today' : fmtDate(e.start, false)}</span>
              <b>{e.title}</b>
              <span className="pc-cat" style={{ ['--c' as any]: CATEGORY[e.category].color }}>
                {CATEGORY[e.category].short}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pc-empty">No upcoming production activities have been published.</p>
      )}
    </section>
  );
};
