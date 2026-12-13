// The Videos page shows only finished films and says nothing when there are none (owner, 2026-12-03: no "No films yet", no repeated
// titles, no unwatched leftovers; the Videos page and its make-a-video tool stay).
// Run: node --test tools/films-shown.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filmFilter, QUIET_MS } from '../void-live-deploy/lib/films-shown.js';
const now = Date.parse('2026-12-03T12:00:00Z'), ago = (ms) => new Date(now - ms).toISOString();
const film = (id, title, age, extra = {}) => ({ id, title, at: ago(age), src: '/api/films?id=' + id, ...extra });
test('a repeated title keeps only the newest film', () => {
  const keep = filmFilter();
  const out = keep([film('a', 'This clock did not exist 1 second ago', 1e6), film('b', 'this  clock did not exist 1 second ago', 2e6), film('c', 'Other', 3e6)], { a: 5, b: 5, c: 5 }, now);
  assert.deepEqual(out.map((f) => f.id), ['a', 'c']);
});
test('a title shown on an earlier page is a repeat on a later one', () => {
  const keep = filmFilter();
  keep([film('a', 'Same', 1e6)], { a: 1 }, now);
  assert.deepEqual(keep([film('b', 'Same', 2e6)], { b: 1 }, now), []);
});
test('an old film nobody watched goes, a new one stays', () => {
  const keep = filmFilter();
  const out = keep([film('old', 'Old', QUIET_MS + 1e6), film('new', 'New', 1e6), film('seen', 'Seen', QUIET_MS + 1e6)], { seen: 2 }, now);
  assert.deepEqual(out.map((f) => f.id), ['new', 'seen']);
});
test('unlisted films and films with nothing to play are never shown', () => {
  const keep = filmFilter();
  assert.deepEqual(keep([film('u', 'U', 1e6, { unlisted: true }), { id: 'n', title: 'N', at: ago(1e6) }, null, {}], {}, now), []);
  assert.deepEqual(keep(undefined), []);
});
test('the page says nothing about an empty list and keeps the make-a-video tool', () => {
  const page = readFileSync(new URL('../void-live-deploy/films/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /No films yet|Loading the films|could not load just now/);
  assert.match(page, /id="maker"/);
  assert.match(page, /import\('\/lib\/films-shown\.js'\)/);
  for (const tag of ['<p class="kicker needs-film" hidden>', '<p class="sub needs-film" hidden>', '<footer class="needs-film" hidden>']) assert.ok(page.includes(tag), tag);
});
