// The installed Verse app is the PWA (manifest id "/", sw.js). A push handler in that same worker
// shows a build note without a new install. The updates page is where the owner turns notifications on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('the installed app keeps its id and can show a push', () => {
  const manifest = JSON.parse(read('../void-live-deploy/manifest.webmanifest'));
  assert.equal(manifest.id, '/');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/?source=app');
  assert.ok(manifest.shortcuts.some((s) => s.url.startsWith('/updates/')));
  const sw = read('../void-live-deploy/sw.js');
  assert.match(sw, /addEventListener\('push'/);
  assert.match(sw, /showNotification/);
  assert.match(sw, /addEventListener\('notificationclick'/);
  const page = read('../void-live-deploy/updates/index.html');
  assert.match(page, /Turn on notifications/);
  assert.match(page, /home screen/);
  assert.ok(page.split(/\s+/).length > 120, 'the page has enough words to stand as a real page');
  assert.match(read('../void-live-deploy/verse-shell.js'), /verse-updates/);
});
