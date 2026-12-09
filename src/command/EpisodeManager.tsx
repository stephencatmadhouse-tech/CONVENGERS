/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Episode and character records — create, edit, delete — for the Production section.
 * Replaces the editing that used to live only on the old production-calendar presentation slide.
 * Writes the same `episodes` / `characters` records through the existing App handlers (permissions,
 * audit log and delete confirmations unchanged): managers edit, administrators create and delete episodes.
 */

import React, { useState } from 'react';
import { Plus, Users } from 'lucide-react';
import { useCommand } from './context.tsx';
import { Banner, Field, Modal } from './ui.tsx';
import type { Episode, EpisodeProductionStatus, EpisodeScopeStatus } from '../types/index.ts';
import { isValidIso } from '../domain/dates.ts';

const STATUSES: EpisodeProductionStatus[] = ['Planned', 'For Confirmation', 'Scheduled', 'Completed', 'Rescheduled'];
const SCOPE_STATUSES: EpisodeScopeStatus[] = ['Not started', 'On-track', 'Delayed', 'Completed'];

type Draft = Omit<Episode, 'id' | 'updatedAt' | 'updatedBy'>;

const blank = (n: number): Draft => ({
  number: n,
  title: '',
  topic: '',
  scopeOfWork: '',
  shootStart: '',
  shootEnd: '',
  releaseDate: '',
  location: '',
  director: '',
  status: 'Planned',
  scopeStatus: 'Not started',
  remarks: '',
  characters: [],
});

export const EpisodeRecordEditor: React.FC<{ episode?: Episode; onClose: () => void }> = ({ episode, onClose }) => {
  const { data, actions, isManager, isAdmin } = useCommand();
  const next = data.episodes.reduce((m, x) => Math.max(m, x.number), 0) + 1;
  const [f, setF] = useState<Draft>(() => (episode ? { ...blank(episode.number), ...episode } : blank(next)));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Draft>) => setF((x) => ({ ...x, ...p }));
  const canSave = episode ? isManager : isAdmin;

  const save = async () => {
    if (!f.title.trim()) return setErr('Enter the episode title.');
    if (!Number.isInteger(f.number) || f.number < 1) return setErr('Enter a valid episode number.');
    if (data.episodes.some((e) => e.number === f.number && e.id !== episode?.id)) return setErr(`Episode ${f.number} already exists.`);
    for (const [k, v] of [['Shoot start', f.shootStart], ['Shoot end', f.shootEnd], ['Release date', f.releaseDate]] as const)
      if (v && !isValidIso(v)) return setErr(`${k} is not a valid date.`);
    if (f.shootStart && f.shootEnd && f.shootEnd < f.shootStart) return setErr('Shoot end is before shoot start.');
    setErr('');
    setBusy(true);
    const clean: Draft = { ...f, title: f.title.trim(), shootEnd: f.shootEnd || f.shootStart };
    if (episode) await actions.updateEpisode(episode.id, clean);
    else await actions.addEpisode(clean);
    setBusy(false);
    onClose();
  };
  const remove = async () => {
    if (!episode) return;
    await actions.deleteEpisode(episode.id);
    onClose();
  };

  return (
    <Modal
      title={episode ? `Edit episode ${episode.number}` : 'New episode'}
      sub="Basic episode record. Production planning (team, checklist, proposed and confirmed dates) is in the episode's Manage panel."
      onClose={onClose}
      width={720}
      footer={
        <>
          {episode && isAdmin && (
            <button type="button" className="cv-btn danger" style={{ marginRight: 'auto' }} disabled={busy} onClick={remove}>
              Delete episode
            </button>
          )}
          <button type="button" className="cv-btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="cv-btn primary" disabled={busy || !canSave} onClick={save}>
            {busy ? 'Saving…' : episode ? 'Save episode' : 'Create episode'}
          </button>
        </>
      }
    >
      {!canSave && <Banner kind="info">{episode ? 'Only a Project Manager or Administrator can edit episode records.' : 'Only an Administrator can create episodes.'}</Banner>}
      <div className="cv-grid cv-g2">
        <Field label="Episode number *">
          <input className="cv-input" type="number" min={1} value={f.number} onChange={(e) => set({ number: parseInt(e.target.value, 10) || 0 })} />
        </Field>
        <Field label="Status">
          <select className="cv-input" value={f.status} onChange={(e) => set({ status: e.target.value as EpisodeProductionStatus })}>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Title *" className="cv-span2">
          <input className="cv-input" value={f.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field label="Topic" className="cv-span2">
          <input className="cv-input" value={f.topic} onChange={(e) => set({ topic: e.target.value })} />
        </Field>
        <Field label="Shoot start">
          <input className="cv-input" type="date" value={f.shootStart} onChange={(e) => set({ shootStart: e.target.value })} />
        </Field>
        <Field label="Shoot end">
          <input className="cv-input" type="date" value={f.shootEnd} onChange={(e) => set({ shootEnd: e.target.value })} />
        </Field>
        <Field label="Release date">
          <input className="cv-input" type="date" value={f.releaseDate} onChange={(e) => set({ releaseDate: e.target.value })} />
        </Field>
        <Field label="Location">
          <input className="cv-input" value={f.location} onChange={(e) => set({ location: e.target.value })} />
        </Field>
        <Field label="Director">
          <input className="cv-input" value={f.director} onChange={(e) => set({ director: e.target.value })} />
        </Field>
        <Field label="Construction scope filmed">
          <input className="cv-input" value={f.scopeOfWork} onChange={(e) => set({ scopeOfWork: e.target.value })} />
        </Field>
        <Field label="Scope status">
          <select className="cv-input" value={f.scopeStatus} onChange={(e) => set({ scopeStatus: e.target.value as EpisodeScopeStatus })}>
            {SCOPE_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <fieldset className="cv-span2 cv-checks" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="cv-dim" style={{ fontSize: 12, marginBottom: 4 }}>
            Characters
          </legend>
          {data.characters.length === 0 && <span className="cv-dim">No characters yet — add them with Manage characters.</span>}
          {data.characters.map((c) => (
            <label key={c.id} className="cv-row" style={{ gap: 6, display: 'inline-flex', marginRight: 14 }}>
              <input
                type="checkbox"
                checked={f.characters.includes(c.id)}
                onChange={(e) => set({ characters: e.target.checked ? [...f.characters, c.id] : f.characters.filter((x) => x !== c.id) })}
              />
              {c.name}
            </label>
          ))}
        </fieldset>
        <Field label="Remarks" className="cv-span2">
          <textarea className="cv-input" rows={3} value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
        </Field>
      </div>
      {err && <Banner kind="error">{err}</Banner>}
    </Modal>
  );
};

export const CharacterManager: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { data, actions, isManager, isAdmin } = useCommand();
  const [name, setName] = useState('');
  const [names, setNames] = useState<Record<string, string>>({});
  const add = async () => {
    const n = name.trim();
    if (!n) return;
    await actions.addCharacter(n);
    setName('');
  };
  return (
    <Modal title="Manage characters" sub="Add, rename or remove characters. Actor and actress accounts are set in Production & Content Calendar → Talent & Availability." onClose={onClose} width={560}>
      <ul className="cv-list" style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
        {data.characters.map((c) => {
          const count = data.episodes.filter((e) => (e.characters || []).includes(c.id)).length;
          const v = names[c.id] ?? c.name;
          return (
            <li key={c.id} className="cv-row" style={{ gap: 8 }}>
              <input className="cv-input" aria-label={`Name of ${c.name}`} value={v} disabled={!isManager} onChange={(e) => setNames({ ...names, [c.id]: e.target.value })} style={{ flex: 1 }} />
              <span className="cv-dim" style={{ minWidth: 80 }}>
                {count} episode{count === 1 ? '' : 's'}
              </span>
              {isManager && (
                <button type="button" className="cv-btn sm" disabled={!v.trim() || v === c.name} onClick={() => actions.updateCharacter(c.id, v.trim())}>
                  Rename
                </button>
              )}
              {isAdmin && (
                <button type="button" className="cv-btn sm danger" onClick={() => actions.deleteCharacter(c.id)}>
                  Remove
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {isManager ? (
        <div className="cv-row" style={{ gap: 8, marginTop: 12 }}>
          <input className="cv-input" aria-label="New character name" placeholder="New character name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} style={{ flex: 1 }} />
          <button type="button" className="cv-btn primary" disabled={!name.trim()} onClick={add}>
            Add character
          </button>
        </div>
      ) : (
        <p className="cv-dim" style={{ marginTop: 12 }}>
          Only a Project Manager or Administrator can change characters.
        </p>
      )}
    </Modal>
  );
};

/** Toolbar for the Production section: new episode, edit an episode record, manage characters. */
export const EpisodeRecordsBar: React.FC = () => {
  const { data, isAdmin, isManager } = useCommand();
  const [editing, setEditing] = useState<Episode | 'new' | null>(null);
  const [chars, setChars] = useState(false);
  const [pick, setPick] = useState('');
  const sorted = [...data.episodes].sort((a, b) => a.number - b.number);
  return (
    <div className="cv-row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
      {isAdmin && (
        <button type="button" className="cv-btn sm primary" onClick={() => setEditing('new')}>
          <Plus size={14} aria-hidden /> New episode
        </button>
      )}
      {isManager && (
        <select
          className="cv-input"
          aria-label="Edit episode record"
          value={pick}
          style={{ maxWidth: 280 }}
          onChange={(e) => {
            const ep = data.episodes.find((x) => x.id === e.target.value);
            if (ep) setEditing(ep);
            setPick('');
          }}
        >
          <option value="">Edit episode record…</option>
          {sorted.map((e) => (
            <option key={e.id} value={e.id}>
              Ep {e.number}: {e.title}
            </option>
          ))}
        </select>
      )}
      <button type="button" className="cv-btn sm" onClick={() => setChars(true)}>
        <Users size={14} aria-hidden /> Manage characters
      </button>
      {editing && <EpisodeRecordEditor episode={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {chars && <CharacterManager onClose={() => setChars(false)} />}
    </div>
  );
};
