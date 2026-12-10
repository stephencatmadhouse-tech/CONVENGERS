/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * CLIENT PORTAL PUBLISHING — the only path from internal data to the
 * Executive & Client Portal:
 *   Draft → For Review → Approved → Published (sanitized copy in `portal`) → Archived
 * Every transition is recorded on the publication and in the audit log.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useCommand } from './context.tsx';
import { Publication, PublicationKind, PublishStatus } from '../types/index.ts';
import { publicationStore, portalStore, clientConfigStore, narrativeStore } from '../firebase/opsStores.ts';
import { hasDataTables, photosToWithdraw, portalReportId } from '../domain/reportRecords.ts';
import { NARRATIVE_STATUS_LABEL } from '../domain/narrative.ts';
import { useClientConfig } from '../firebase/useClientConfig.ts';
import { setDrivePublication } from '../drive/driveClient.ts';
import { SecureImg } from '../drive/SecureMedia.tsx';
import { forecastCompletion } from '../domain/metrics.ts';
import { SyncChip, SYNC_LABEL } from './ui.tsx';
import type { ProjectProfile } from '../domain/journey.ts';
import { useStore } from '../firebase/useStore.ts';
import { newId } from '../firebase/collectionStore.ts';
import { uploadFile } from '../firebase/files.ts';
import { firestoreData } from '../firebase/firestoreData.ts';
import { buildPortalSnapshot, canTransition, nextTransitions, portalRecordFor, transitionPublication, PUBLISH_LABEL, PortalSnapshot, VISIBILITY_HEX, visibilityOf } from '../domain/portal.ts';
import { isConstructionItem } from '../domain/categories.ts';
import { fmtDate } from '../domain/dates.ts';
import { Banner, Card, Empty, Field, Kpi, Modal, Pill, ConfirmDialog } from './ui.tsx';
import { ReportStatusStamp } from './Reports.tsx';
import { plural } from '../utils/plural.ts';

export const STATUS_HEX_PUB: Record<PublishStatus, string> = {
  draft: '#68738A',
  review: '#FF9A1F',
  approved: '#4BE08A',
  published: '#7B4DFF',
  archived: '#9CA3AF',
};

const KIND_PLURAL: Record<PublicationKind, string> = {
  snapshot: 'Project status updates',
  photo: 'Progress photos',
  document: 'Client documents',
  consideration: 'Major considerations',
  update: 'Important updates',
};

const KIND_LABEL: Record<PublicationKind, string> = {
  snapshot: 'Project status update',
  photo: 'Progress photo',
  document: 'Document',
  consideration: 'Major consideration',
  update: 'Important update',
};

export const Publishing: React.FC<{ tab?: string }> = ({ tab = 'overview' }) => {
  const { user, actions } = useCommand();
  const pubs = useStore(publicationStore);
  const portal = useStore(portalStore);
  const narr = useStore(narrativeStore);
  const [editing, setEditing] = useState<Publication | null>(null);
  const [confirm, setConfirm] = useState<{ p: Publication; to: PublishStatus } | null>(null);

  const transition = async (p: Publication, to: PublishStatus) => {
    if (!canTransition(p.status, to, user.role)) {
      actions.toast('Your role cannot perform this step. Approval and publishing are done by a Project Manager.');
      return;
    }
    if (p.kind === 'snapshot' && (to === 'review' || to === 'approved' || to === 'published') && !p.payload?.journey) {
      actions.toast('This status update was created with an earlier version of the app and has no construction journey. Archive it and create a new status update.');
      return;
    }
    try {
      const next = transitionPublication(p, to, user.name);
      // Google Drive files become viewable on the client portal only while published
      const driveId: string | undefined = p.payload?.fileId;
      if (to === 'published' && driveId) await setDrivePublication(driveId, true, user.name);
      if (to === 'published') await portalStore.put(portalRecordFor(next, user.name));
      if (p.status === 'published' && to !== 'published') {
        await portalStore.remove(p.id);
        // kept public while another published item (a weekly report's gallery photos, another publication) still shows it
        const still = photosToWithdraw(driveId ? [driveId] : [], {
          publishedReports: narr.items.filter((x) => x.publishedAt),
          publishedPhotoFileIds: pubs.items.filter((x) => x.id !== p.id && x.kind === 'photo' && x.status === 'published' && x.payload?.fileId).map((x) => String(x.payload.fileId)),
        });
        for (const id of still) await setDrivePublication(id, false, user.name).catch(() => undefined);
      }
      const res = await publicationStore.put(next);
      await firestoreData.logAudit(user, `PUBLICATION_${to.toUpperCase()}`, 'Publication', p.id, `${p.title}: ${p.status} → ${to}`);
      actions.toast(
        res === 'local'
          ? 'Saved on this device only (shared storage unavailable)'
          : to === 'published'
          ? 'Published — now visible on the Executive & Client Portal'
          : `Status changed to ${PUBLISH_LABEL[to]}`
      );
    } catch (err) {
      actions.toast(err instanceof Error ? err.message : 'Could not change status');
    }
  };

  const list = (kinds: PublicationKind[]) => pubs.items.filter((p) => kinds.includes(p.kind));

  return (
    <div className="cv-grid" style={{ gap: 14 }}>
      {(!pubs.shared || !portal.shared) && pubs.loaded && (
        <Banner kind="warn">
          Shared publishing storage is not available yet — deploy the updated firestore.rules. Until then publications stay on this device and are{' '}
          <b>not</b> visible to external users.
        </Banner>
      )}
      {tab === 'overview' && <LiveOverview pubs={pubs.items} portalCount={portal.items.length} portalItems={portal.items} />}
      {tab === 'snapshot' && <SnapshotTab items={list(['snapshot'])} onEdit={setEditing} onStep={(p, to) => setConfirm({ p, to })} />}
      {tab === 'considerations' && (
        <ItemsTab
          kinds={['consideration', 'update']}
          items={list(['consideration', 'update'])}
          intro="Client-appropriate project concerns, schedule considerations and important updates. Write them for the client — do not paste internal notes."
          onEdit={setEditing}
          onStep={(p, to) => setConfirm({ p, to })}
        />
      )}
      {tab === 'gallery' && (
        <ItemsTab kinds={['photo']} items={list(['photo'])} intro="Approved site photographs for the progress gallery." onEdit={setEditing} onStep={(p, to) => setConfirm({ p, to })} />
      )}
      {tab === 'documents' && (
        <ItemsTab
          kinds={['document']}
          items={list(['document'])}
          intro="Documents prepared for client download. Prepare them from the Document Repository (button “Prepare for portal”)."
          onEdit={setEditing}
          onStep={(p, to) => setConfirm({ p, to })}
          noCreate
        />
      )}
      {tab === 'reports' && <ReportsTab />}
      {editing && <PublicationEditor pub={editing} onClose={() => setEditing(null)} />}
      {confirm && (
        <ConfirmDialog
          title={`${nextTransitions(confirm.p.status).find((t) => t.to === confirm.to)?.label}?`}
          message={
            confirm.to === 'published' ? (
              <>
                <b>{confirm.p.title}</b> will become visible to project owners, executives and client representatives on the Executive &amp; Client Portal.
              </>
            ) : confirm.p.status === 'published' ? (
              <>
                <b>{confirm.p.title}</b> will be removed from the client portal.
              </>
            ) : (
              <>
                Change <b>{confirm.p.title}</b> from {PUBLISH_LABEL[confirm.p.status]} to {PUBLISH_LABEL[confirm.to]}.
              </>
            )
          }
          confirmLabel={nextTransitions(confirm.p.status).find((t) => t.to === confirm.to)?.label || 'Confirm'}
          onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            const c = confirm;
            setConfirm(null);
            await transition(c.p, c.to);
          }}
        />
      )}
    </div>
  );
};

const LiveOverview: React.FC<{ pubs: Publication[]; portalCount: number; portalItems: { kind: string; publishedAt: string; content: any; localOnly?: boolean }[] }> = ({
  pubs,
  portalCount,
  portalItems,
}) => {
  const { actions, reports } = useCommand();
  const nar = useStore(narrativeStore);
  const by = (s: PublishStatus) => pubs.filter((p) => p.status === s).length;
  const narPublished = nar.items.filter((n) => hasDataTables(n) && n.publishedAt);
  const repPublished = narPublished.length + reports.filter((r) => r.status === 'published' && !narPublished.some((n) => portalReportId(n) === r.id)).length;
  return (
    <>
      <Card title="How information reaches the client portal" note="Internal records are never shown to external users directly">
        <div className="cv-sub" style={{ marginTop: 0 }}>
          The Executive &amp; Client Portal reads only content that has been <b>approved and published</b> here. Publishing writes a client-safe copy: construction
          progress, milestones, dates (marked Confirmed / Tentative / Target) and the narratives you write. Responsible persons, internal remarks, issues,
          corrective actions, procurement, budget and production details are never included. Staff prepare drafts and submit them for review; Project
          Managers approve, publish and archive.
        </div>
        <ul className="cv-sub" style={{ margin: '8px 0 0', paddingLeft: 18 }}>
          <li>
            <b>Internal Only</b> — drafts, items for review and archived items. Never shown to clients.
          </li>
          <li>
            <b>Stakeholder Approved</b> — approved by a project manager and ready to publish. Not on the portal until it is published.
          </li>
          <li>
            <b>Published</b> — the client-safe copy is on the portal. Unpublishing removes it.
          </li>
        </ul>
        <div className="cv-row" style={{ marginTop: 10 }}>
          <a className="cv-btn primary sm" href="#/portal/overview">
            Preview the client portal
          </a>
          <button type="button" className="cv-btn sm" onClick={() => actions.navigate('publishing/snapshot')}>
            Prepare a project status update
          </button>
        </div>
      </Card>
      <div className="cv-kpis">
        <Kpi label="Live on portal" value={portalCount} color="#7B4DFF" sub="Published items incl. reports" />
        <Kpi label="For review" value={by('review')} color={by('review') ? '#B45309' : undefined} />
        <Kpi label="Approved, not published" value={by('approved')} />
        <Kpi label="Drafts" value={by('draft')} />
        <Kpi label="Published reports" value={repPublished} />
      </div>
      <LiveVsPublished portalItems={portalItems} />
      <ProfileEditor />
      <Card title="Waiting for action">
        {pubs.filter((p) => p.status === 'review' || p.status === 'approved').length ? (
          <div className="cv-list">
            {pubs
              .filter((p) => p.status === 'review' || p.status === 'approved')
              .map((p) => (
                <div key={p.id} className="cv-li">
                  <div className="cv-li-main">
                    <div className="cv-li-t">{p.title}</div>
                    <div className="cv-li-s">
                      {KIND_LABEL[p.kind]} · updated {fmtDate(p.updatedAt.slice(0, 10))} by {p.updatedBy}
                    </div>
                  </div>
                  <Pill label={PUBLISH_LABEL[p.status]} color={STATUS_HEX_PUB[p.status]} />
                  <button
                    type="button"
                    className="cv-btn sm"
                    onClick={() => actions.navigate(`publishing/${p.kind === 'snapshot' ? 'snapshot' : p.kind === 'photo' ? 'gallery' : p.kind === 'document' ? 'documents' : 'considerations'}`)}
                  >
                    Open
                  </button>
                </div>
              ))}
          </div>
        ) : (
          <Empty>Nothing is waiting for review or publishing.</Empty>
        )}
      </Card>
    </>
  );
};

const Steps: React.FC<{ p: Publication; onStep: (p: Publication, to: PublishStatus) => void }> = ({ p, onStep }) => {
  const { user } = useCommand();
  return (
    <span className="cv-row" style={{ gap: 4 }}>
      {nextTransitions(p.status).map((t) => (
        <button
          key={t.to}
          type="button"
          className={`cv-btn sm ${t.to === 'published' || t.to === 'approved' ? 'primary' : ''}`}
          disabled={!canTransition(p.status, t.to, user.role)}
          title={!canTransition(p.status, t.to, user.role) ? 'Project Manager approval required' : undefined}
          onClick={() => onStep(p, t.to)}
        >
          {t.label}
        </button>
      ))}
    </span>
  );
};

const PubTable: React.FC<{ items: Publication[]; onEdit: (p: Publication) => void; onStep: (p: Publication, to: PublishStatus) => void }> = ({ items, onEdit, onStep }) => {
  const [showArchived, setShowArchived] = useState(false);
  const shown = items.filter((p) => showArchived || p.status !== 'archived');
  return (
    <>
      <label className="cv-row" style={{ fontSize: 13 }}>
        <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived
      </label>
      {shown.length ? (
        <div className="cv-table-wrap">
          <table className="cv-table">
            <thead>
              <tr>
                <th className="sticky">Item</th>
                <th>Type</th>
                <th>Status</th>
                <th>Client visibility</th>
                <th>Last change</th>
                <th>Workflow</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id}>
                  <td className="sticky clickable" style={{ minWidth: 220, cursor: 'pointer' }} onClick={() => onEdit(p)}>
                    <div className="cv-strong">{p.title}</div>
                    <div className="cv-dim">
                      {p.id}
                      {p.localOnly ? ' · this device only' : ''}
                    </div>
                  </td>
                  <td className="nowrap">{KIND_LABEL[p.kind]}</td>
                  <td>
                    <Pill label={PUBLISH_LABEL[p.status]} color={STATUS_HEX_PUB[p.status]} />
                  </td>
                  <td>
                    <Pill label={visibilityOf(p.status)} color={VISIBILITY_HEX[visibilityOf(p.status)]} />
                  </td>
                  <td className="cv-dim nowrap">
                    {fmtDate(p.updatedAt.slice(0, 10))} · {p.updatedBy}
                  </td>
                  <td>
                    <Steps p={p} onStep={onStep} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No items yet.</Empty>
      )}
    </>
  );
};

const SnapshotTab: React.FC<{ items: Publication[]; onEdit: (p: Publication) => void; onStep: (p: Publication, to: PublishStatus) => void }> = ({ items, onEdit, onStep }) => {
  const { register, data, metrics, today, user, actions, canEdit, dataSync } = useCommand();
  const cfg = useClientConfig();
  const preview = useMemo(
    () => buildPortalSnapshot(register, data.milestones, metrics, today, { journey: cfg.journey, profile: cfg.profile }),
    [register, data.milestones, metrics, today, cfg.journey, cfg.profile]
  );
  const synced = dataSync.state === 'live';
  const create = async () => {
    if (!synced) {
      actions.toast('Not created: the project data on this device is not confirmed by the shared database.');
      return;
    }
    const now = new Date().toISOString();
    const p: Publication = {
      id: newId('SNP'),
      kind: 'snapshot',
      title: `Project status update — ${fmtDate(today)}`,
      status: 'draft',
      payload: preview,
      periodStart: today,
      periodEnd: today,
      history: [{ at: now, by: user.name, to: 'draft', note: 'Created from the live master register' }],
      createdAt: now,
      createdBy: user.name,
      updatedAt: now,
      updatedBy: user.name,
    };
    const res = await publicationStore.put(p);
    await firestoreData.logAudit(user, 'CREATE_SNAPSHOT_PUBLICATION', 'Publication', p.id, p.title);
    actions.toast(res === 'shared' ? 'Draft status update created — submit it for review' : 'Draft saved on this device only');
  };
  return (
    <>
      <Card
        title="Project status update for the portal"
        note="Freezes today's client-safe figures (progress, categories, construction journey stages, milestones) into a draft. The portal shows the most recently published update."
        actions={
          canEdit && (
            <>
              <SyncChip state={dataSync.state} />
              <button type="button" className="cv-btn primary sm" onClick={create} disabled={!synced} title={synced ? undefined : SYNC_LABEL[dataSync.state]?.detail}>
                Add New Status Update
              </button>
            </>
          )
        }
      >
        {!synced && (
          <Banner kind="warn">
            A status update can only be created from data confirmed by the shared database. {SYNC_LABEL[dataSync.state]?.detail} Device-only data is never published
            to the client portal.
          </Banner>
        )}
        <SnapshotSummary s={preview} />
      </Card>
      <Card title="Status updates">
        <PubTable items={items} onEdit={onEdit} onStep={onStep} />
      </Card>
    </>
  );
};

export const SnapshotSummary: React.FC<{ s: PortalSnapshot }> = ({ s }) => (
  <div className="cv-grid" style={{ gap: 10 }}>
    <div className="cv-kpis">
      <Kpi label="Status" value={s.status} />
      <Kpi label="Overall progress" value={`${s.actualPct.toFixed(1)}%`} sub={`Planned ${s.plannedPct.toFixed(1)}%`} accent />
      <Kpi label="Completed / in progress" value={`${s.counts.completed} / ${s.counts.ongoing}`} />
      <Kpi label="Target completion" value={s.targetCompletion ? fmtDate(s.targetCompletion) : 'Not yet provided'} />
    </div>
    <div className="cv-dim">
      Includes {s.phases.length} construction phases, {s.milestones.length} milestones, {s.completed.length} recently completed, {s.ongoing.length} ongoing and{' '}
      {plural(s.upcoming.length, 'upcoming activity', 'upcoming activities')}, {plural(s.scheduleUpdates.length, 'schedule change')}. Excludes owners, internal remarks, issues, procurement, budget and
      production details.
    </div>
  </div>
);

const ItemsTab: React.FC<{
  kinds: PublicationKind[];
  items: Publication[];
  intro: string;
  onEdit: (p: Publication) => void;
  onStep: (p: Publication, to: PublishStatus) => void;
  noCreate?: boolean;
}> = ({ kinds, items, intro, onEdit, onStep, noCreate }) => {
  const { canEdit, user, today, route } = useCommand();
  const blank = (kind: PublicationKind): Publication => {
    const now = new Date().toISOString();
    return {
      id: newId(kind === 'photo' ? 'PHO' : kind === 'update' ? 'UPD' : 'CON'),
      kind,
      title: '',
      status: 'draft',
      payload: kind === 'photo' ? { url: '', caption: '', date: today, category: 'Site progress' } : { text: '', date: today, category: '', impact: '' },
      history: [],
      createdAt: '',
      createdBy: user.name,
      updatedAt: now,
      updatedBy: user.name,
    };
  };
  // Quick action: #/publishing/gallery/new opens a new photo
  useEffect(() => {
    if (route.param === 'new' && canEdit && !noCreate) onEdit(blank(kinds[0]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.param]);
  return (
    <Card
      title={kinds.map((k, i) => (i ? KIND_PLURAL[k].toLowerCase() : KIND_PLURAL[k])).join(' and ')}
      note={intro}
      actions={
        canEdit && !noCreate ? (
          <>
            {kinds.map((k) => (
              <button key={k} type="button" className="cv-btn primary sm" onClick={() => onEdit(blank(k))}>
                Add New {KIND_LABEL[k]}
              </button>
            ))}
          </>
        ) : undefined
      }
    >
      <PubTable items={items} onEdit={onEdit} onStep={onStep} />
    </Card>
  );
};

const ReportsTab: React.FC = () => {
  const { reports, actions } = useCommand();
  const nar = useStore(narrativeStore);
  const current = nar.items.filter((n) => hasDataTables(n)).sort((a, b) => b.periodStart.localeCompare(a.periodStart));
  // Reports prepared in the earlier format that no report in Reports has replaced
  const earlier = reports.filter((r) => !current.some((n) => portalReportId(n) === r.id && (n.publishedAt || n.status === 'approved' || n.status === 'final')));
  return (
    <>
      <Card title="Weekly & monthly reports" note="Reports are approved in Reports, then published from there. Only a client-safe version is published.">
        {current.length ? (
          <div className="cv-list">
            {current.map((n) => (
              <div key={n.id} className="cv-li">
                <div className="cv-li-main">
                  <div className="cv-li-t">{n.title}</div>
                  <div className="cv-li-s">
                    {n.publishedAt
                      ? `On the client portal since ${fmtDate(n.publishedAt.slice(0, 10))}`
                      : n.status === 'approved' || n.status === 'final'
                      ? 'Approved, not published'
                      : 'Not yet approved'}
                    {n.versions?.length ? ` · rev. ${n.versions.length}` : ''}
                  </div>
                </div>
                <Pill color={n.publishedAt ? '#7B4DFF' : undefined} label={n.publishedAt ? 'Published' : NARRATIVE_STATUS_LABEL[n.status]} />
                <button type="button" className="cv-btn sm" onClick={() => actions.navigate(`narrative/archive/${n.id}`)}>
                  Open
                </button>
              </div>
            ))}
          </div>
        ) : (
          <Empty>No weekly or monthly reports yet. Prepare them in Reports.</Empty>
        )}
      </Card>
      {earlier.length > 0 && (
        <Card title="Earlier reports" note="Prepared in the earlier report format. They can be read and exported; a report for the same period in Reports replaces them on the client portal.">
          <div className="cv-list">
            {earlier.map((r) => (
              <div key={r.id} className="cv-li">
                <div className="cv-li-main">
                  <div className="cv-li-t">{r.title}</div>
                  <div className="cv-li-s">
                    {r.publishedAt ? `Published ${fmtDate(r.publishedAt.slice(0, 10))}` : r.approvedAt ? `Approved ${fmtDate(r.approvedAt.slice(0, 10))}` : 'Not yet approved'}
                  </div>
                </div>
                <ReportStatusStamp report={r} />
                <button type="button" className="cv-btn sm" onClick={() => actions.navigate(`narrative/archive/legacy=${r.id}`)}>
                  Open
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}
    </>
  );
};

const PublicationEditor: React.FC<{ pub: Publication; onClose: () => void }> = ({ pub, onClose }) => {
  const { user, actions, canEdit, isAdmin } = useCommand();
  const journeyStages = [...useClientConfig().journey.stages].sort((a, b) => a.order - b.order);
  const { register } = useCommand();
  const activityNames = useMemo(() => [...new Set(register.filter(isConstructionItem).map((r) => r.name))].sort(), [register]);
  const [f, setF] = useState<Publication>(pub);
  const [confirmDel, setConfirmDel] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const editable = canEdit && (f.status === 'draft' || f.status === 'review') && f.kind !== 'snapshot';
  const isNew = !pub.createdAt;
  const setPayload = (k: string, v: unknown) => setF((x) => ({ ...x, payload: { ...x.payload, [k]: v } }));

  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      let payload = f.payload;
      if (file) {
        const up = await uploadFile('portal', file, { folderKey: 'photos', reportingDate: payload.date || undefined, category: payload.category, description: payload.caption || undefined });
        payload = { ...payload, url: up.url, fileId: up.fileId };
      }
      if (f.kind === 'photo' && !payload.url) throw new Error('Choose a photo to upload or paste an image link.');
      const now = new Date().toISOString();
      const next: Publication = {
        ...f,
        payload,
        title: f.title.trim(),
        createdAt: f.createdAt || now,
        createdBy: f.createdBy || user.name,
        updatedAt: now,
        updatedBy: user.name,
        history: isNew ? [{ at: now, by: user.name, to: 'draft' }] : f.history,
      };
      const res = await publicationStore.put(next);
      await firestoreData.logAudit(user, isNew ? 'CREATE_PUBLICATION' : 'EDIT_PUBLICATION', 'Publication', next.id, next.title);
      actions.toast(res === 'shared' ? 'Saved' : 'Saved on this device only');
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Modal
      title={isNew ? `New ${KIND_LABEL[f.kind].toLowerCase()}` : f.title}
      sub={`${f.id} · ${KIND_LABEL[f.kind]} · ${PUBLISH_LABEL[f.status]}`}
      onClose={onClose}
      width={720}
      footer={
        <>
          {isAdmin && !isNew && f.status !== 'published' && (
            <button
              type="button"
              className="cv-btn danger"
              style={{ marginRight: 'auto' }}
              onClick={() => setConfirmDel(true)}
            >
              Delete
            </button>
          )}
          <button type="button" className="cv-btn ghost" onClick={onClose}>
            Close
          </button>
          {editable && (
            <button type="button" className="cv-btn primary" disabled={busy || !f.title.trim()} onClick={save}>
              {busy ? 'Saving…' : 'Save Changes'}
            </button>
          )}
        </>
      }
    >
      {err && <Banner kind="error">{err}</Banner>}
      {!editable && f.kind !== 'snapshot' && <Banner kind="info">Content can only be edited while the item is a Draft or For Review. Return it to draft to change it.</Banner>}
      {f.kind === 'snapshot' ? (
        <SnapshotSummary s={f.payload as PortalSnapshot} />
      ) : (
        <fieldset className="cv-fieldset" disabled={!editable}>
          <legend>Client-facing content</legend>
          <Field label="Title" className="full">
            <input className="cv-input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </Field>
          {(f.kind === 'consideration' || f.kind === 'update') && (
            <>
              <Field label={f.kind === 'consideration' ? 'Description for the client' : 'Update text'} className="full">
                <textarea className="cv-textarea" value={f.payload.text || ''} onChange={(e) => setPayload('text', e.target.value)} />
              </Field>
              <Field label="Date">
                <input type="date" className="cv-input" value={f.payload.date || ''} onChange={(e) => setPayload('date', e.target.value)} />
              </Field>
              {f.kind === 'update' && (
                <Field label="Category" hint="Groups the update on the client portal.">
                  <select className="cv-select" value={f.payload.category || 'Construction update'} onChange={(e) => setPayload('category', e.target.value)}>
                    {['Construction update', 'Important reminder', 'Project announcement', 'Production update', 'Educational content'].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Image link (optional)" className="full" hint="A published photo or public image link shown with the update.">
                <input className="cv-input" value={f.payload.image || ''} onChange={(e) => setPayload('image', e.target.value || undefined)} />
              </Field>
              <Field label="Attachment title (optional)">
                <input className="cv-input" value={f.payload.attachment?.title || ''} onChange={(e) => setPayload('attachment', e.target.value || f.payload.attachment?.url ? { ...(f.payload.attachment || {}), title: e.target.value } : undefined)} />
              </Field>
              <Field label="Attachment link (optional)" hint="Only link files that are approved for clients.">
                <input className="cv-input" value={f.payload.attachment?.url || ''} onChange={(e) => setPayload('attachment', e.target.value || f.payload.attachment?.title ? { ...(f.payload.attachment || {}), url: e.target.value } : undefined)} />
              </Field>
              {f.kind === 'consideration' && (
                <>
                  <Field label="Category" hint="Client action required and schedule adjustments get their own sections on the client portal.">
                    <select className="cv-select" value={f.payload.category || ''} onChange={(e) => setPayload('category', e.target.value)}>
                      <option value="">Important announcement</option>
                      {['Important announcement', 'Client action required', 'Schedule adjustment', 'Weather', 'Permits', 'Design change'].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                      {f.payload.category && !['Important announcement', 'Client action required', 'Schedule adjustment', 'Weather', 'Permits', 'Design change'].includes(f.payload.category) && (
                        <option>{f.payload.category}</option>
                      )}
                    </select>
                  </Field>
                  <Field label="Schedule impact (optional)" className="full">
                    <input className="cv-input" value={f.payload.impact || ''} onChange={(e) => setPayload('impact', e.target.value)} />
                  </Field>
                </>
              )}
            </>
          )}
          {f.kind === 'photo' && (
            <>
              <Field label="Photo (upload)" className="full" hint={f.payload.url ? 'A photo is attached; choose a new file to replace it.' : undefined}>
                <input type="file" accept="image/*" className="cv-input" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              </Field>
              <Field label="…or image link" className="full">
                <input className="cv-input" value={f.payload.url || ''} onChange={(e) => setPayload('url', e.target.value)} />
              </Field>
              <Field label="Caption" className="full">
                <textarea className="cv-textarea" value={f.payload.caption || ''} onChange={(e) => setPayload('caption', e.target.value)} />
              </Field>
              <Field label="Date taken">
                <input type="date" className="cv-input" value={f.payload.date || ''} onChange={(e) => setPayload('date', e.target.value)} />
              </Field>
              <Field label="Category">
                <select className="cv-select" value={f.payload.category || 'Site progress'} onChange={(e) => setPayload('category', e.target.value)}>
                  {['Site progress', 'Structural progress', 'Completed works', 'Monthly documentation'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Construction Journey stage" hint="Shown as actual site progress for this stage in the 3D Construction Journey.">
                <select className="cv-select" value={f.payload.stageId || ''} onChange={(e) => setPayload('stageId', e.target.value || undefined)}>
                  <option value="">Match by date</option>
                  {journeyStages.map((st) => (
                    <option key={st.id} value={st.id}>
                      {String(st.order).padStart(2, '0')} · {st.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Project activity (optional)" hint="Lets clients filter the gallery by activity.">
                <select className="cv-select" value={f.payload.activity || ''} onChange={(e) => setPayload('activity', e.target.value || undefined)}>
                  <option value="">Not linked</option>
                  {activityNames.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                  {f.payload.activity && !activityNames.includes(f.payload.activity) && <option>{f.payload.activity}</option>}
                </select>
              </Field>
              {f.payload.url && (
                <div className="full">
                  <SecureImg src={f.payload.url} alt="" style={{ maxWidth: '100%', maxHeight: 260, borderRadius: 10, border: '1px solid var(--cv-line)' }} />
                </div>
              )}
            </>
          )}
          {f.kind === 'document' && (
            <>
              <Field label="Description" className="full">
                <textarea className="cv-textarea" value={f.payload.description || ''} onChange={(e) => setPayload('description', e.target.value)} />
              </Field>
              <Field label="Category" hint="Documents are grouped by category on the client portal.">
                <input className="cv-input" list="pub-doc-cats" value={f.payload.category || ''} onChange={(e) => setPayload('category', e.target.value)} />
                <datalist id="pub-doc-cats">
                  {['Progress reports', 'Approved project documents', 'Construction documentation', 'Turnover documents', 'Other approved attachments'].map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>
              <Field label="Date">
                <input type="date" className="cv-input" value={f.payload.date || ''} onChange={(e) => setPayload('date', e.target.value)} />
              </Field>
              <Field label="Who can download" hint="Never share internal financial, contractual or management documents.">
                <select className="cv-select" value={f.payload.audience || 'owners'} onChange={(e) => setPayload('audience', e.target.value === 'stakeholders' ? 'stakeholders' : undefined)}>
                  <option value="owners">Project Owner &amp; Executives</option>
                  <option value="stakeholders">All signed-in clients &amp; stakeholders</option>
                </select>
              </Field>
              <div className="full cv-dim">File: {f.payload.fileName || f.payload.url || 'Not yet provided'}</div>
            </>
          )}
        </fieldset>
      )}
      {f.history?.length > 0 && (
        <fieldset className="cv-fieldset">
          <legend>Audit trail</legend>
          <div className="full cv-list">
            {[...f.history].reverse().map((h, i) => (
              <div key={i} className="cv-li">
                <div className="cv-li-main">
                  <div className="cv-li-t">
                    {h.from ? `${PUBLISH_LABEL[h.from]} → ` : ''}
                    {PUBLISH_LABEL[h.to]}
                  </div>
                  <div className="cv-li-s">
                    {fmtDate(h.at.slice(0, 10))} {h.at.slice(11, 16)} · {h.by}
                    {h.note ? ` · ${h.note}` : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </fieldset>
      )}
      </Modal>
      {confirmDel && (
        <ConfirmDialog
          title="Delete this draft?"
          message="The draft is deleted from Client Portal Management. Nothing published on the client portal changes. This cannot be undone."
          confirmLabel="Delete"
          danger
          onCancel={() => setConfirmDel(false)}
          onConfirm={async () => {
            setConfirmDel(false);
            await publicationStore.remove(f.id);
            await firestoreData.logAudit(user, 'DELETE_PUBLICATION', 'Publication', f.id, f.title);
            onClose();
          }}
        />
      )}
    </>
  );
};

// ---------------- Live vs published consistency ----------------
const LiveVsPublished: React.FC<{ portalItems: { kind: string; publishedAt: string; content: any; localOnly?: boolean }[] }> = ({ portalItems }) => {
  const { metrics, actions } = useCommand();
  const pub = portalItems.filter((p) => p.kind === 'snapshot' && !p.localOnly).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  const snap = pub?.content as PortalSnapshot | undefined;
  const rows: { label: string; live: string; published: string }[] = [
    { label: 'Actual Progress', live: `${metrics.actualPct.toFixed(1)}%`, published: snap ? `${snap.actualPct.toFixed(1)}%` : '—' },
    { label: 'Planned Progress', live: `${metrics.plannedPct.toFixed(1)}%`, published: snap ? `${snap.plannedPct.toFixed(1)}%` : '—' },
    { label: 'Project Status', live: metrics.health, published: snap ? snap.status : '—' },
    { label: 'Original Target Completion', live: fmtDate(metrics.targetCompletion), published: snap?.targetCompletion ? fmtDate(snap.targetCompletion) : '—' },
    {
      label: 'Forecast Completion',
      live: fmtDate(forecastCompletion(metrics)),
      published: snap ? fmtDate(snap.forecastCompletion || snap.projectedCompletion) : '—',
    },
  ];
  const outdated = !snap || rows.some((r) => r.live !== r.published);
  return (
    <Card
      title="Client portal vs live project data"
      note={snap ? `Client portal shows the status published on ${fmtDate(pub!.publishedAt.slice(0, 10))} (as of ${fmtDate(snap.asOf)}).` : 'No project status has been published yet.'}
      actions={
        <button type="button" className="cv-btn sm" onClick={() => actions.navigate('publishing/snapshot')}>
          {outdated ? 'Prepare an updated status' : 'View status updates'}
        </button>
      }
    >
      {outdated ? (
        <Banner kind="warn">The client portal is not showing the latest figures. Publish a new project status update so both views match.</Banner>
      ) : (
        <Banner kind="ok">The client portal matches the live project figures.</Banner>
      )}
      <div className="cv-table-wrap">
        <table className="cv-table">
          <thead>
            <tr>
              <th>Indicator</th>
              <th>Live (internal)</th>
              <th>Published (client portal)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td>{r.label}</td>
                <td>
                  <b>{r.live}</b>
                </td>
                <td style={{ color: r.live !== r.published ? 'var(--cv-red-text)' : undefined }}>{r.published}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
};

// ---------------- Project profile shown on the client dashboard ----------------
const ProfileEditor: React.FC = () => {
  const { isManager, user, actions } = useCommand();
  const cfg = useClientConfig();
  const [f, setF] = useState<ProjectProfile | null>(null);
  const cur = f || cfg.profile;
  const save = async () => {
    const rec: ProjectProfile = { ...cur, id: 'profile', updatedAt: new Date().toISOString(), updatedBy: user.name };
    const res = await clientConfigStore.put(rec as any);
    setF(null);
    actions.toast(res === 'shared' ? 'Project profile saved — it appears on the portal with the next published status update' : 'Saved on this device only');
  };
  return (
    <Card title="Project profile" note="Shown on the client dashboard. Published with the next project status update.">
      <div className="cv-grid cv-g3">
        <Field label="Client name">
          <input className="cv-input" value={cur.clientName || ''} disabled={!isManager} onChange={(e) => setF({ ...cur, clientName: e.target.value })} />
        </Field>
        <Field label="Project location">
          <input className="cv-input" value={cur.location || ''} disabled={!isManager} onChange={(e) => setF({ ...cur, location: e.target.value })} />
        </Field>
        <Field label="Welcome message (optional)">
          <input className="cv-input" value={cur.welcome || ''} disabled={!isManager} onChange={(e) => setF({ ...cur, welcome: e.target.value })} />
        </Field>
      </div>
      {isManager && (
        <div className="cv-row" style={{ marginTop: 10 }}>
          <button type="button" className="cv-btn primary sm" onClick={save} disabled={!f}>
            Save Changes
          </button>
          {f && (
            <button type="button" className="cv-btn ghost sm" onClick={() => setF(null)}>
              Cancel
            </button>
          )}
        </div>
      )}
    </Card>
  );
};
