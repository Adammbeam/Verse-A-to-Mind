// node --test tools/trace-review.test.mjs: Verse's nightly trace review (void-live-deploy/lib/trace-review.js,
// functions/api/review/latest.js and nightly.js) on an in-memory D1 (node:sqlite), a fake model and a fake chat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as R from '../void-live-deploy/lib/trace-review.js';
import { noteHit } from '../void-live-deploy/lib/trace-hits.js';
import { onRequestGet as latestGet } from '../void-live-deploy/functions/api/review/latest.js';
import { onRequestPost as nightlyPost } from '../void-live-deploy/functions/api/review/nightly.js';
import { models, FREE_MODEL } from '../void-live-deploy/lib/models.js';

function fakeD1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({
    bind: (...b) => stmt(sql, b),
    run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; },
    first: async () => db.prepare(sql).get(...a) || null,
    all: async () => ({ results: db.prepare(sql).all(...a) }),
  });
  return { prepare: (sql) => stmt(sql), raw: db };
}

const NOW = Date.UTC(2026, 11, 3, 4, 10, 0); // 04:10 UTC, the nightly cron
const iso = (ms) => new Date(ms).toISOString();
const SHA_BAD = 'abcdef1234567890abcdef1234567890abcdef12', SHA_OK = '1111111222222233333334444444555555566666';

function seeded() {
  const DB = fakeD1(), x = (s) => DB.raw.exec(s);
  x('CREATE TABLE void_code_deploys (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, sha TEXT NOT NULL, deployment TEXT NOT NULL, state TEXT NOT NULL, url TEXT NOT NULL, by TEXT NOT NULL)');
  x('CREATE TABLE void_code_checks (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, ref TEXT NOT NULL, sha TEXT NOT NULL, state TEXT NOT NULL, summary TEXT NOT NULL, by TEXT NOT NULL)');
  x('CREATE TABLE void_queue (id TEXT PRIMARY KEY, ask TEXT, target TEXT, state TEXT, note TEXT, at TEXT, updated TEXT)');
  x('CREATE TABLE void_misses (id TEXT PRIMARY KEY, ask TEXT, count INTEGER, first TEXT, last TEXT, fallback TEXT)');
  x('CREATE TABLE void_shortfalls (day TEXT NOT NULL, place TEXT NOT NULL, reason TEXT NOT NULL, n INTEGER NOT NULL, last TEXT NOT NULL, PRIMARY KEY (day, place, reason))');
  // void_actions, void_automation_runs and void_trace_hits are left missing on purpose: a missing source is an empty list, never a stop
  const ins = (sql, ...a) => DB.raw.prepare(sql).run(...a);
  ins('INSERT INTO void_code_deploys (at, sha, deployment, state, url, by) VALUES (?, ?, ?, ?, ?, ?)', NOW - 3600e3, SHA_BAD, 'dep-aaaaaa', 'failed', '', 'runner');
  ins('INSERT INTO void_code_deploys (at, sha, deployment, state, url, by) VALUES (?, ?, ?, ?, ?, ?)', NOW - 7200e3, SHA_OK, 'dep-bbbbbb', 'live', '', 'runner');
  ins('INSERT INTO void_code_deploys (at, sha, deployment, state, url, by) VALUES (?, ?, ?, ?, ?, ?)', NOW - 30 * 3600e3, SHA_OK, 'dep-cccccc', 'rolled back', '', 'runner'); // older than a day
  ins('INSERT INTO void_code_checks (at, ref, sha, state, summary, by) VALUES (?, ?, ?, ?, ?, ?)', NOW - 1800e3, 'refs/heads/main', SHA_BAD, 'red', 'secret summary text', 'ci');
  ins('INSERT INTO void_code_checks (at, ref, sha, state, summary, by) VALUES (?, ?, ?, ?, ?, ?)', NOW - 1700e3, 'refs/heads/main', SHA_OK, 'green', 'ok', 'ci');
  ins('INSERT INTO void_queue (id, ask, state, note, updated) VALUES (?, ?, ?, ?, ?)', 'heal:weather', 'a member\'s private ask', 'queued', 'tries 2 · its claim died', iso(NOW - 600e3));
  ins('INSERT INTO void_queue (id, ask, state, note, updated) VALUES (?, ?, ?, ?, ?)', 'feature:x', 'fine', 'building', 'claimed by team:beam', iso(NOW - 600e3));
  ins('INSERT INTO void_misses (id, ask, count, first, last) VALUES (?, ?, ?, ?, ?)', 'm1', 'what is my bank password', 3, iso(NOW - 9e6), iso(NOW - 900e3));
  ins('INSERT INTO void_misses (id, ask, count, first, last) VALUES (?, ?, ?, ?, ?)', 'm2', 'old ask', 5, iso(NOW - 9e7), iso(NOW - 9e7));
  ins('INSERT INTO void_shortfalls (day, place, reason, n, last) VALUES (?, ?, ?, ?, ?)', '2026-12-02', 'answer', 'busy', 4, iso(NOW - 4000e3));
  return DB;
}

test('facts: the last 24 hours only, counts and safe ids, never an ask or a check summary', async () => {
  const DB = seeded();
  await noteHit({ DB }, '/api/answer', 503, 100, NOW - 600e3);
  const f = R.buildFacts(await R.readDay({ DB }, NOW));
  assert.deepEqual(f.deploys, { total: 2, live: 1, failed: 1, rolledBack: 0, bad: [{ sha: 'abcdef1', state: 'failed' }] });
  assert.equal(f.checks.red, 1); assert.deepEqual(f.checks.redOn, ['main@abcdef1']);
  assert.deepEqual(f.jobsGivenBack, { n: 1, top: [{ id: 'heal:weather', tries: 2, state: 'queued' }] });
  assert.deepEqual(f.misses, { asks: 1, hits: 3 });
  assert.deepEqual(f.shortfalls, [{ what: 'answer / busy', n: 4 }]);
  assert.equal(f.errors5xx.total, 1);
  const s = JSON.stringify(f);
  for (const leak of ['bank password', 'private ask', 'secret summary', SHA_BAD]) assert.ok(!s.includes(leak), leak);
  const rules = R.rulesReview(f);
  assert.ok(rules.wrong.some((l) => /1 deploy\(s\) failed/.test(l)));
  assert.ok(rules.change.length >= 1 && rules.change.length <= R.MAX_ITEMS);
  assert.deepEqual(R.rulesReview(R.buildFacts({ now: NOW })).wrong, ['Nothing in the records failed in the last 24 hours.']);
});

test('the model\'s review is kept only when it parses and names no number the facts lack', () => {
  const f = R.buildFacts({ now: NOW, deploys: [{ at: NOW - 1e3, sha: SHA_BAD, state: 'failed' }] });
  assert.ok(R.checkModel('{"wrong":["1 deploy failed (abcdef1)."],"change":["Add a build check before merge."]}', f));
  assert.equal(R.checkModel('{"wrong":["7 deploys failed."],"change":["x x x x"]}', f), null); // 7 is invented
  assert.equal(R.checkModel('no json here', f), null);
  assert.equal(R.checkModel('{"wrong":[],"change":["a b c d"]}', f), null);
  assert.equal(models('trace'), FREE_MODEL);
});

test('reviewTick: waits for the hour, writes once a day with the model, posts to #general, and the public view is whitelisted', async () => {
  const DB = seeded(), posts = [], calls = [];
  const AI = { run: async (model, input) => { calls.push({ model, input }); return { response: '{"wrong":["1 deploy failed and 1 check went red on main."],"change":["Fix main before the next merge."]}' }; } };
  const env = { DB, AI }, postFn = async (m) => { posts.push(m); };
  const early = await R.reviewTick(env, Date.UTC(2026, 11, 3, 3, 0), { postFn });
  assert.equal(early.done, false); assert.equal(posts.length, 0);
  const first = await R.reviewTick(env, NOW, { postFn });
  assert.equal(first.done, true); assert.equal(first.review.by, 'model'); assert.equal(first.review.posted, true);
  assert.equal(calls.length, 1); assert.equal(calls[0].model, models('trace'));
  assert.ok(!JSON.stringify(calls[0].input).includes('bank password'));
  assert.equal(posts.length, 1); assert.equal(posts[0].c, 'general');
  assert.match(posts[0].body, /^Nightly trace review \(2026-12-03 UTC/); assert.match(posts[0].body, /What to change:\n- Fix main/);
  const again = await R.reviewTick(env, NOW + 300e3, { postFn, force: true });
  assert.equal(again.done, false); assert.equal(again.why, 'already reviewed today'); assert.equal(posts.length, 1);

  const res = await latestGet({ env });
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.ok, true); assert.equal(j.day, '2026-12-03'); assert.equal(j.by, 'model');
  assert.deepEqual(Object.keys(j).sort(), ['at', 'by', 'change', 'day', 'facts', 'ok', 'posted', 'window', 'wrong']);
  assert.ok(!JSON.stringify(j).includes('bank password') && !JSON.stringify(j).includes('note'));
  assert.equal((await latestGet({ env: { DB: fakeD1() } })).status, 404);
});

test('reviewTick: a model that invents a number, or no model, falls back to the rules\' review', async () => {
  const liar = { DB: seeded(), AI: { run: async () => ({ response: '{"wrong":["42 deploys failed."],"change":["Panic."]}' }) } };
  const a = await R.reviewTick(liar, NOW, {});
  assert.equal(a.review.by, 'rules'); assert.match(a.review.note, /did not hold/);
  const off = await R.reviewTick({ DB: seeded() }, NOW, {});
  assert.equal(off.review.by, 'rules'); assert.ok(off.review.wrong.length >= 1);
  const busy = await R.reviewTick({ DB: seeded(), AI: { run: async () => { throw new Error('429 busy'); } } }, NOW, {});
  assert.equal(busy.review.by, 'rules'); assert.match(busy.review.note, /busy/);
});

test('POST /api/review/nightly is the owner\'s only', async () => {
  const res = await nightlyPost({ request: new Request('https://a-to-mind.com/api/review/nightly', { method: 'POST' }), env: { DB: seeded() }, now: NOW });
  assert.equal(res.status, 401);
});
