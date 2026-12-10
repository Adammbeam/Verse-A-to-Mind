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
  const app = read('../void-live-deploy/updates/app.js');
  assert.match(page, /Turn on notifications/);
  assert.doesNotMatch(page, /changelog|commit published|home screen/);
  assert.match(app, /button\.addEventListener\('click'/);
  assert.match(app, /Verse notifications are on/);
  assert.match(app, /Notifications on/);
  assert.doesNotMatch(app, /Sign in as the owner/);
  assert.match(read('../void-live-deploy/verse-shell.js'), /verse-updates/);
});
