#!/usr/bin/env node
/**
 * Builds the single-file Convengers Bahay Build monthly alignment deck.
 *
 *   node presentation/build.mjs
 *
 * Inputs  (presentation/src): deck.html (shell + styles), deck.js (logic),
 *         baseline.json (Master Project Tracker snapshot), data/store.json
 *         (monthly reports), img/* (brand art), mep/* (MEP drawing sheets,
 *         git-ignored; optional)
 * Output  presentation/dist/convengers-monthly-alignment.html (no MEP drawings;
 *         safe to commit) and, when src/mep/ exists,
 *         presentation/dist/convengers-monthly-alignment.private.html (with the
 *         drawings; git-ignored, use it for the meeting and the artifact)
 *
 * The output is self-contained (images and data embedded) so it can be
 * opened from disk, emailed, or published as a private artifact. It is NOT
 * placed under public/ because it contains project data.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = (p) => join(here, 'src', p);
const dataUri = (file, mime) => `data:${mime};base64,${readFileSync(src(file)).toString('base64')}`;

const baseline = JSON.stringify(JSON.parse(readFileSync(src('baseline.json'), 'utf8'))).replace(/</g, '\\u003c');
const js = readFileSync(src('deck.js'), 'utf8');
if (js.includes('</script')) throw new Error('deck.js must not contain a closing script tag');

let html = readFileSync(src('deck.html'), 'utf8');
const swap = (token, value) => {
  if (!html.includes(token)) throw new Error('Missing token ' + token);
  html = html.split(token).join(value);
};
swap('__BASELINE__', baseline);
// Reporting data: every month's report, embedded so the deck opens with it (src/data/store.json)
const storeFile = src('data/store.json');
swap('__DECK_DATA__', existsSync(storeFile) ? JSON.stringify(JSON.parse(readFileSync(storeFile, 'utf8'))).replace(/</g, '\\u003c') : 'null');
// MEP drawing sheets (src/mep/, git-ignored: signed engineering drawings stay out of the public repository)
const mepDir = src('mep');
let mep = null;
if (existsSync(join(mepDir, 'manifest.json'))) {
  mep = JSON.parse(readFileSync(join(mepDir, 'manifest.json'), 'utf8'));
  const mime = (f) => (f.endsWith('.png') ? 'image/png' : f.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
  mep.sheets = mep.sheets.filter((s) => existsSync(join(mepDir, s.img))).map((s) => {
    const thumb = s.img.replace(/\.(png|webp|jpe?g)$/, '-t.webp');
    return Object.assign({}, s, { src: dataUri('mep/' + s.img, mime(s.img)), thumb: existsSync(join(mepDir, thumb)) ? dataUri('mep/' + thumb, 'image/webp') : '' });
  });
}
swap('__IMG_EMBLEM__', dataUri('img/emblem.jpg', 'image/jpeg'));
swap('__IMG_WORDMARK__', dataUri('img/wordmark.jpg', 'image/jpeg'));
swap('__IMG_HOUSE__', dataUri('img/house.webp', 'image/webp'));
swap('__IMG_STRUCTURE__', dataUri('img/house-structure.webp', 'image/webp'));
swap('/*__DECK_JS__*/', js);

// Public build (tracked in git): never contains the drawings.
// Private build (git-ignored, *.private.html): the same deck with the MEP drawing sheets embedded.
const write = (name, mepJson) => {
  const out = join(here, 'dist', name);
  const doc = html.split('__MEP_DATA__').join(mepJson);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, doc);
  console.log(`Built ${out} (${(doc.length / 1024).toFixed(0)} KB)`);
};
if (!html.includes('__MEP_DATA__')) throw new Error('Missing token __MEP_DATA__');
write('convengers-monthly-alignment.html', 'null');
if (mep) write('convengers-monthly-alignment.private.html', JSON.stringify(mep).replace(/</g, '\\u003c'));
