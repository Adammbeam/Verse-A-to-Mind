// Verse 1.<n>: n counts landed change requests, and the announcements carry it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { landingsOf, versionRecord, computeVersion } from './verse-version.mjs';
import { groupByVersion, versionForEntry, dayLabel } from '../void-live-deploy/lib/verse-version.js';
import { withVersion } from '../void-live-deploy/lib/build-notice.js';
import { plain } from '../void-live-deploy/lib/layer/whats-new.js';

const log = [
  'bbbbbbbbb\t2026-12-03T10:00:00-05:00\tchange request cr/grok-bot/two (1234567ab)',
  'aaaaaaaaa\t2026-12-02T14:28:33-05:00\tchange request cr/NoteClerk/one (597cd9ba6)',
  'ccccccccc\t2026-12-04T10:00:00-05:00\tSome ordinary commit (#12)',
].join('\n');

test('landings are counted oldest first and other commits are ignored', () => {
  const l = landingsOf(log);
  assert.equal(l.length, 2);
  assert.equal(l[0].name, 'cr/NoteClerk/one');
  const rec = versionRecord(l, { head: 'dddddddddd' });
  assert.equal(rec.version, '1.2');
  assert.equal(rec.label, 'Verse 1.2');
  assert.deepEqual(rec.history, [[1, '2026-12-02T19:28:33Z'], [2, '2026-12-03T15:00:00Z']]);
});

test('this checkout has a version that matches its landed change requests', () => {
  const rec = computeVersion();
  assert.match(rec.version, /^1\.\d+$/);
  assert.ok(rec.landed >= 198);
  const file = JSON.parse(readFileSync(new URL('../void-live-deploy/version.json', import.meta.url), 'utf8'));
  assert.match(file.version, /^1\.\d+$/);
});

test('each changelog line gets the version it shipped in, grouped newest first', () => {
  const rec = { version: '1.3', landed: 3, history: [[1, '2026-12-10T12:00:00Z'], [2, '2026-12-13T12:00:00Z'], [3, '2026-12-14T15:00:00Z']] };
  assert.equal(versionForEntry(rec.history, '2026-12-10T11:00:00Z', 3), 1);
  assert.equal(versionForEntry(rec.history, '2026-12-12T11:00:00Z', 3), 2);
  assert.equal(versionForEntry(rec.history, '2026-12-14T16:00:00Z', 3), 3);
  const groups = groupByVersion([
    { at: '2026-12-14T14:00:00Z', what: 'Comet Chase is in the arcade.' },
    { at: '2026-12-13T11:00:00Z', what: 'Echo Rooms can be shared.' },
    { at: '2026-12-01T11:00:00Z', what: 'Too old.' },
  ], rec, { since: Date.parse('2026-12-07T00:00:00Z'), plain });
  assert.deepEqual(groups.map((g) => g.heading), ['Verse 1.3 · Dec 14', 'Verse 1.2 · Dec 13']);
  assert.deepEqual(groups[0].lines, ['Comet Chase is in the arcade']);
  assert.equal(dayLabel('2026-12-14T02:00:00Z'), 'Dec 13');
});

test('a build note and the runner deploy carry the version', () => {
  assert.equal(withVersion('Comet Chase went live.', '1.199'), 'Verse 1.199 · Comet Chase went live.');
  assert.equal(withVersion('Verse 1.199 · x', '1.199'), 'Verse 1.199 · x');
  assert.equal(withVersion('x', null), 'x');
  assert.match(readFileSync(new URL('./verse-runner.mjs', import.meta.url), 'utf8'), /stampVersion\(dir\);/);
});
