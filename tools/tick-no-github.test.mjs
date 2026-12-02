// Verse's clock reads no GitHub (2026-12-02): one whole tick (POST /api/automations/tick: rules, the crew, the landing line, settling hand-ins,
// retiring junk, the code store) with every outside request recorded. Not one goes to github.com or api.github.com. Hand-ins settle from
// the store instead: a change request deployed in void_code_cr, a GitHub pull request whose "(#n)" the runner saw land on main.
// Run: node --test tools/tick-no-github.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { onRequestPost } from '../void-live-deploy/functions/api/automations/tick.js';
import * as API from '../void-live-deploy/functions/api/team.js';
import { prOf, settleCrOf } from '../void-live-deploy/lib/team-busy.js';
import { handInLink, reviewNote } from '../void-live-deploy/lib/team.js';
import * as C from '../void-live-deploy/lib/codestore.js';
import { landingTick } from '../void-live-deploy/lib/landing-post.js';
import { mainState } from '../void-live-deploy/lib/team-crew-run.js';
import { codestoreTick } from '../void-live-deploy/lib/codestore-tick.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; }, first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  return { raw: db, prepare: (sql) => stmt(sql), batch: async (list) => Promise.all(list.map((s) => s.run())) };
}
const r2 = () => { const m = new Map(); return { head: async (k) => (m.has(k) ? { size: 1 } : null), get: async () => null, put: async (k, v) => { m.set(k, v); } }; };

test('one whole tick makes zero requests to GitHub', async () => {
  const DB = d1(), env = { DB, CODE: r2(), READ_TOKEN: 'tick-test-owner', SALT: 's' }; // secret-scan: ok
  for (const t of C.TABLES) await DB.prepare(t).run();
  DB.raw.exec("CREATE TABLE IF NOT EXISTS void_queue (id TEXT PRIMARY KEY, ask TEXT, target TEXT, state TEXT, note TEXT, at TEXT, updated TEXT)");
  DB.raw.prepare('INSERT INTO void_queue (id, ask, target, state, note, at, updated) VALUES (?, ?, ?, ?, ?, ?, ?)').run('j1', 'x', 'feature:x', 'building', reviewNote('Seat', 'https://github.com/Adammbeam/Verse-A-to-Mind/pull/9'), '2026-12-01', '2026-12-01');
  DB.raw.prepare('INSERT INTO void_queue (id, ask, target, state, note, at, updated) VALUES (?, ?, ?, ?, ?, ?, ?)').run('j2', 'Repair helper/gone until it lands: x', 'heal:x', 'queued', '', '2026-12-01', '2026-12-01');
  const seen = [], real = globalThis.fetch;
  globalThis.fetch = async (u) => { seen.push(String(u && u.url ? u.url : u)); return new Response('{}', { status: 404 }); };
  const later = [];
  try {
    const r = await onRequestPost({ request: new Request('https://a-to-mind.com/api/automations/tick', { method: 'POST', headers: { authorization: 'Bearer tick-test-owner' } }), env, waitUntil: (p) => later.push(p) });
    assert.notEqual(r.status, 401);
    await Promise.all(later);
  } finally { globalThis.fetch = real; }
  const gh = seen.filter((u) => /(^|\/\/)([\w.-]+\.)?github(usercontent)?\.com/i.test(u));
  assert.deepEqual(gh, [], 'no request to GitHub on the clock');
  assert.ok(seen.length > 0, 'the spy saw the tick\'s other requests, so it was in the path');
});

test('a change-request link is a hand-in; it settles from the store when deployed; a GitHub PR settles once the runner saw it merge', async () => {
  const cr = 'https://a-to-mind.com/code/verse.git/crs/box/fix-1';
  assert.equal(handInLink(cr), cr); assert.equal(handInLink('https://github.com/a/b/pull/3'), 'https://github.com/a/b/pull/3');
  assert.equal(handInLink('https://evil.example/code/verse.git/crs/x'), ''); assert.equal(handInLink(cr + '/../../x'), '');
  assert.deepEqual(prOf(reviewNote('Seat', cr, 'did it')), { url: cr, cr: 'box/fix-1' });
  assert.equal(prOf(reviewNote('Seat', 'https://github.com/Adammbeam/Verse-A-to-Mind/pull/54')).n, 54);
  assert.equal(settleCrOf({ state: 'verified' }), 'live'); assert.equal(settleCrOf({ state: 'deployed' }), 'wait'); assert.equal(settleCrOf({ state: 'closed' }), 'back');
  const DB = d1(), env = { DB, CREW_SITE: 'a-to-mind.com' };
  for (const t of C.TABLES) await DB.prepare(t).run();
  DB.raw.exec('CREATE TABLE void_queue (id TEXT PRIMARY KEY, note TEXT, state TEXT, updated TEXT)');
  DB.raw.prepare('INSERT INTO void_queue VALUES (?, ?, ?, ?)').run('jc', reviewNote('Seat', cr), 'building', '2026-12-01');
  DB.raw.prepare('INSERT INTO void_queue VALUES (?, ?, ?, ?)').run('jp', reviewNote('Seat', 'https://github.com/Adammbeam/Verse-A-to-Mind/pull/77'), 'building', '2026-12-01');
  DB.raw.prepare("INSERT INTO void_code_cr (id, ref, title, author, state, created_at, updated_at) VALUES ('box/fix-1', 'refs/heads/cr/box/fix-1', 't', 'team:Seat', 'checking', 1, 1)").run();
  const noFetch = () => { throw new Error('no fetch'); };
  assert.equal(await API.settleReviews(env, 1000, noFetch, 6), 0, 'nothing settles while the CR is checking and #77 has not been seen');
  DB.raw.exec("UPDATE void_code_cr SET state = 'verified'");
  DB.raw.prepare('INSERT INTO void_code_merged (pr, sha, at) VALUES (?, ?, ?)').run(77, 'a'.repeat(40), 1);
  assert.equal(await API.settleReviews(env, 2000, noFetch, 6), 2);
  assert.match(DB.raw.prepare('SELECT note FROM void_queue WHERE id = ?').get('jc').note, /verified live in Verse code store/);
  assert.match(DB.raw.prepare('SELECT note FROM void_queue WHERE id = ?').get('jp').note, /merged; live page check still to come/);
});

test('the landing line, main\'s state and the code store tick read the store, not GitHub', async () => {
  const DB = d1(), env = { DB, CODE: r2() };
  for (const t of C.TABLES) await DB.prepare(t).run();
  DB.raw.exec('CREATE TABLE IF NOT EXISTS void_landing_seen (k TEXT PRIMARY KEY, v TEXT, at INTEGER)');
  const fetcher = () => { throw new Error('no fetch'); };
  assert.equal((await landingTick(env, 1, { fetcher, say: () => {} })).reason, 'no landing');
  assert.equal(await mainState(env), null);
  DB.raw.prepare("INSERT INTO void_code_deploys (at, sha, deployment, state, url, by) VALUES (1, ?, 'dep-1', 'live', 'https://dep1.a-to-mind.pages.dev', 'runner:box')").run('b'.repeat(40));
  DB.raw.prepare("INSERT INTO void_code_cr (id, ref, title, author, state, merge_sha, created_at, updated_at) VALUES ('box/a', 'refs/heads/cr/box/a', 'Add a thing', 'team:Seat', 'verified', ?, 1, 1)").run('b'.repeat(40));
  const said = []; const r = await landingTick(env, 2, { fetcher, say: (l) => said.push(l) });
  assert.equal(r.posted, true); assert.match(said[0], /team:Seat landed Add a thing/);
  assert.equal((await landingTick(env, 3, { fetcher, say: (l) => said.push(l) })).posted, false, 'the same landing is posted once');
  assert.deepEqual(await mainState(env), { red: false, checks: [], sha: 'b'.repeat(12) });
  DB.raw.prepare("INSERT INTO void_code_deploys (at, sha, deployment, state, url, by) VALUES (2, ?, 'dep-2', 'rolled back', '', 'runner:box')").run('c'.repeat(40));
  assert.equal((await mainState(env)).red, true);
  assert.equal(await codestoreTick({ DB }, 1), 'no store');
  assert.equal(await codestoreTick(env, 1), 'empty');
  DB.raw.prepare("INSERT INTO void_code_refs (name, sha, at, by) VALUES ('refs/heads/main', ?, 0, 'runner:box')").run('b'.repeat(40));
  assert.equal(await codestoreTick(env, 3600e3), 'fresh'); assert.equal(await codestoreTick(env, 48 * 3600e3), 'quiet 48h');
  assert.deepEqual(C.mergedFromLog('a'.repeat(40) + ' Fix it (#12)\n' + 'b'.repeat(40) + ' no number\n'), [{ pr: 12, sha: 'a'.repeat(40) }]);
  assert.equal(C.mergedOf({ prs: [{ pr: 1, sha: 'x' }] }).ok, false);
});
