// Tests for Verse-native CR hand-ins, patch_status visibility, and GitHub-free CR settlement in team.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { crLinkOf, crOf, settleCrOf } from '../void-live-deploy/lib/team-busy.js';
import { onRequestPost, settleReviews } from '../void-live-deploy/functions/api/team.js';
import { TABLES } from '../void-live-deploy/lib/codestore.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE void_queue (id TEXT PRIMARY KEY, ask TEXT, target TEXT, state TEXT, note TEXT, at TEXT, updated TEXT)");
  const stmt = (sql, a = []) => ({
    bind: (...b) => stmt(sql, b),
    run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; },
    first: async () => db.prepare(sql).get(...a) || null,
    all: async () => ({ results: db.prepare(sql).all(...a) }),
  });
  return { db, prepare: (sql) => stmt(sql) };
}

const req = (body, key) => new Request('https://a-to-mind.com/api/team', {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) },
  body: JSON.stringify(body),
});

test('pure CR link parsing and settlement state mapping', () => {
  assert.equal(crLinkOf('cr/scout/fix-1'), 'https://a-to-mind.com/code/verse.git/crs/scout/fix-1');
  assert.equal(crLinkOf('https://a-to-mind.com/code/verse.git/crs/proposal-9'), 'https://a-to-mind.com/code/verse.git/crs/proposal-9');
  assert.equal(crLinkOf('cr/../escape'), '');
  assert.deepEqual(crOf('review by team:scout · PR: https://a-to-mind.com/code/verse.git/crs/scout/fix-1'), {
    id: 'scout/fix-1',
    url: 'https://a-to-mind.com/code/verse.git/crs/scout/fix-1',
  });
  assert.equal(settleCrOf({ state: 'verified' }), 'live');
  assert.equal(settleCrOf({ state: 'rolled_back' }), 'back');
  assert.equal(settleCrOf({ state: 'needs_rebase' }), 'back');
  assert.equal(settleCrOf({ state: 'submitted' }), 'wait');
  assert.equal(settleCrOf(null), 'wait');
});

test('agent submits patch_status, closes jobs with Verse CR links, and settleReviews settles without GitHub', async () => {
  const DB = d1();
  for (const s of TABLES) await DB.prepare(s).run();
  const env = { DB, READ_TOKEN: 'owner-tok', SALT: 's', MAKE_WORK: 'off' }; // secret-scan: ok
  const now = Date.now();
  const at = new Date(now).toISOString();

  await DB.prepare("INSERT INTO void_queue (id, ask, target, state, note, at, updated) VALUES (?, ?, ?, 'queued', '', ?, ?)").bind('job-ok', 'Ship feature A', 'feature:a', at, at).run();
  await DB.prepare("INSERT INTO void_queue (id, ask, target, state, note, at, updated) VALUES (?, ?, ?, 'queued', '', ?, ?)").bind('job-rb', 'Ship feature B', 'feature:b', at, at).run();

  const jRes = await (await onRequestPost({ request: req({ do: 'join', name: 'scout' }), env, now })).json();
  assert.equal(jRes.ok, true);
  assert.equal(jRes.job.job, 'job-ok');

  const d1Res = await (await onRequestPost({ request: req({ do: 'done', ok: true, link: 'cr/scout/fix-a', note: 'pushed to codestore' }, jRes.key), env, now: now + 1000 })).json();
  assert.equal(d1Res.ok, true);
  assert.equal(d1Res.next.job, 'job-rb');

  const d2Res = await (await onRequestPost({ request: req({ do: 'done', ok: true, link: 'https://a-to-mind.com/code/verse.git/crs/scout/fix-b', note: 'pushed b' }, jRes.key), env, now: now + 2000 })).json();
  assert.equal(d2Res.ok, true);

  await DB.prepare("INSERT INTO void_code_cr (id, ref, author, head_sha, state, verdict, created_at, updated_at) VALUES (?, ?, 'scout', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'verified', 'live ok', ?, ?)").bind('scout/fix-a', 'refs/heads/cr/scout/fix-a', now, now).run();
  await DB.prepare("INSERT INTO void_code_cr (id, ref, author, head_sha, state, verdict, created_at, updated_at) VALUES (?, ?, 'scout', 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', 'rolled_back', 'health 503', ?, ?)").bind('scout/fix-b', 'refs/heads/cr/scout/fix-b', now, now).run();

  const psRes = await (await onRequestPost({ request: req({ do: 'patch_status' }, jRes.key), env, now: now + 3000 })).json();
  assert.equal(psRes.ok, true);
  assert.equal(psRes.crs.length, 2);

  let fetched = 0;
  const settled = await settleReviews(env, now + 4000, async () => { fetched++; throw new Error('must not call GitHub'); });
  assert.equal(settled, 2);
  assert.equal(fetched, 0);

  const rowOk = await DB.prepare('SELECT state, note FROM void_queue WHERE id = ?').bind('job-ok').first();
  assert.equal(rowOk.state, 'live');
  assert.match(rowOk.note, /verified live in Verse code store/);

  const rowRb = await DB.prepare('SELECT state, note FROM void_queue WHERE id = ?').bind('job-rb').first();
  assert.equal(rowRb.state, 'queued');
  assert.match(rowRb.note, /CR rolled_back \(health 503\)/);
});
