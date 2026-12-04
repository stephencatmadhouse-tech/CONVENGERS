#!/usr/bin/env node
/**
 * Builds the single-file Convengers Bahay Build monthly alignment deck.
 *
 *   node presentation/build.mjs
 *
 * Inputs  (presentation/src): deck.html (shell + styles), deck.js (logic),
 *         baseline.json (Master Project Tracker snapshot), img/* (brand art)
 * Output  presentation/dist/convengers-monthly-alignment.html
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
swap('__IMG_EMBLEM__', dataUri('img/emblem.jpg', 'image/jpeg'));
swap('__IMG_WORDMARK__', dataUri('img/wordmark.jpg', 'image/jpeg'));
swap('__IMG_HOUSE__', dataUri('img/house.webp', 'image/webp'));
swap('__IMG_STRUCTURE__', dataUri('img/house-structure.webp', 'image/webp'));
swap('/*__DECK_JS__*/', js);

const out = join(here, 'dist', 'convengers-monthly-alignment.html');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`Built ${out} (${(html.length / 1024).toFixed(0)} KB)`);
