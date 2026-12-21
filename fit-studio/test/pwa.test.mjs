import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const sw = readFileSync(new URL('sw.js', root), 'utf8');
const shell = JSON.parse(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));

test('every file the service worker saves for offline use exists', () => {
  for (const f of shell) assert.ok(existsSync(new URL(f === './' ? 'index.html' : f, root)), `${f} is missing`);
});

test('every script, style and data file the app loads is saved for offline use', () => {
  for (const f of ['app.js', 'logic.js', 'tracker.js', 'camera.js', 'bodymap.js', 'config.js', 'style.css', 'catalog.json', 'index.html']) assert.ok(shell.includes(f), `${f} not cached`);
});

test('manifest is installable: name, start url, standalone, and 192 + 512 icons incl. maskable', () => {
  const m = JSON.parse(readFileSync(new URL('manifest.webmanifest', root), 'utf8'));
  assert.equal(m.display, 'standalone'); assert.ok(m.name && m.start_url);
  for (const size of ['192x192', '512x512']) {
    assert.ok(m.icons.some((i) => i.sizes === size && i.purpose === 'any'), `any ${size}`);
    assert.ok(m.icons.some((i) => i.sizes === size && i.purpose === 'maskable'), `maskable ${size}`);
  }
  for (const i of m.icons) assert.ok(existsSync(new URL(i.src, root)), `${i.src} missing`);
});

test('service worker only touches this site, never the video clips', () => {
  assert.match(sw, /url\.origin !== self\.location\.origin/);
});
