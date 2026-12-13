// Thread 8491: a hand-in goes to a second seat for review, never the author, one review job at a time per change.
// A recorded pass is one more gate: tools/local-ship.mjs still proves the diff, and tools/judgment.mjs still fails closed.
// Run: node --test tools/second-review.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { authorOf, reviewerFor, planReview, verdictOf, gatesGreen, readyToLand } from '../void-live-deploy/lib/second-review.js';
import * as API from '../void-live-deploy/functions/api/team.js';
import { judgeDiff } from './judgment.mjs';

const T0 = Date.UTC(2026, 10, 25, 20);
const DIFF = 'diff --git a/docs/hello.md b/docs/hello.md\nnew file mode 100644\n--- /dev/null\n+++ b/docs/hello.md\n@@ -0,0 +1 @@\n+hello from a seat\n';
const OWNER = 'owner-test'; // secret-scan: ok

test('pure helpers: author, reviewer, one review at a time, verdict, ready to land', () => {
  assert.equal(authorOf('patch by team:writer · proposal x'), 'writer');
  assert.equal(authorOf('review of proposal x by team:writer · offered to team:reader'), 'writer');
  assert.equal(reviewerFor('writer', ['writer', 'reader']), 'reader');
  assert.equal(reviewerFor('writer', ['writer']), '', 'the author alone cannot review');
  const plan = planReview({ id: 'p1', author: 'writer', seats: ['writer', 'reader'], now: T0 });
  assert.equal(plan.target, 'review:p1');
  assert.equal(plan.reviewer, 'reader');
  assert.equal(authorOf(plan.note), 'writer');
  assert.ok(plan.ask.length <= 200 && plan.note.length <= 300);
  assert.equal(planReview({ id: 'p1', author: 'writer', seats: ['reader'], open: [{ target: 'review:p1', state: 'queued' }], now: T0 }), null, 'one review job at a time');
  assert.equal(planReview({ id: 'p1', author: 'writer', seats: ['reader'], open: [{ target: 'review:p1', state: 'building' }], now: T0 }), null);
  assert.equal(planReview({ id: 'p1', author: 'writer', seats: ['writer'], now: T0 }), null);
  assert.equal(planReview({ id: '', author: 'writer', seats: ['reader'], now: T0 }), null);
  assert.deepEqual(verdictOf('done by team:reader · pass, gates green'), { by: 'reader', pass: true });
  assert.deepEqual(verdictOf('done by team:reader · fail'), { by: 'reader', pass: false });
  assert.equal(verdictOf('done by team:reader · no'), null);
  const green = { state: 'checking', verdict: 'gates passed on a throwaway worktree', author: 'team:writer' };
  assert.equal(gatesGreen(green), true);
  assert.equal(readyToLand(green, { note: 'done by team:reader · pass, gates green' }), true);
  assert.equal(readyToLand(green, null), false);
  assert.equal(readyToLand(green, { note: 'done by team:reader · fail' }), false);
  assert.equal(readyToLand(green, { note: 'done by team:writer · pass' }), false, 'the author cannot pass their own work');
  assert.equal(readyToLand({ state: 'open', verdict: '' }, { note: 'done by team:reader · pass' }), false, 'green gates are still required');
});

function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; }, first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  return { prepare: (sql) => stmt(sql), raw: db };
}
const post = async (env, body, key, now = T0) => { const r = await API.onRequestPost({ env, now, request: new Request('https://verse.test/api/team', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.8.0.1', ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body) }) }); return { status: r.status, ...(await r.json()) }; };

test('a fixture hand-in files a review job to another seat, the author cannot take it, and a recorded pass makes it ready to land', async () => {
  const DB = d1(), env = { DB, SALT: 's', READ_TOKEN: OWNER, VOID_OWNER_TOKEN: OWNER, MAKE_WORK: 'off' };
  DB.raw.exec('CREATE TABLE void_queue (id TEXT PRIMARY KEY, ask TEXT, target TEXT, state TEXT, note TEXT, at TEXT, updated TEXT)');
  for (const id of ['j1', 'j2']) DB.raw.prepare("INSERT INTO void_queue VALUES (?, ?, 'heal:hello-' || ?, 'queued', '', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z')").run(id, 'note number ' + id, id);
  const writer = await post(env, { do: 'join', name: 'writer' });
  assert.equal(writer.status, 201);
  const reader = await post(env, { do: 'join', name: 'reader' });
  assert.equal(reader.status, 201);

  const hand = await post(env, { do: 'patch', diff: DIFF, note: 'hello note' }, writer.key, T0 + 4000);
  assert.equal(hand.status, 201, hand.say);
  const rev = DB.raw.prepare("SELECT * FROM void_queue WHERE target LIKE 'review:%'").get();
  assert.ok(rev, 'a review job was filed for the hand-in');
  assert.equal(rev.target, 'review:' + hand.proposal);
  assert.equal(rev.state, 'queued');
  assert.equal(authorOf(rev.note), 'writer');
  assert.match(rev.note, /offered to team:reader/);
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM void_queue WHERE target = ?").get(rev.target).n, 1, 'one review job at a time per change');

  // the author, free after handing in, is refused the review job
  const asked = await post(env, { do: 'next' }, writer.key, T0 + 6000);
  assert.ok(!asked.job || asked.job.target !== rev.target, 'the author is not handed their own review');
  assert.equal(DB.raw.prepare('SELECT state FROM void_queue WHERE id = ?').get(rev.id).state, 'queued');

  // a different seat takes it and records a pass in its thread
  DB.raw.prepare('UPDATE void_team_agents SET job = NULL WHERE name = ?').run('reader');
  const took = await post(env, { do: 'claim', job: rev.id }, reader.key, T0 + 8000);
  assert.equal(took.ok, true, took.say || took.error);
  assert.match(DB.raw.prepare('SELECT note FROM void_queue WHERE id = ?').get(rev.id).note, /^claimed by team:reader/);
  const done = await post(env, { do: 'done', ok: true, note: 'pass, gates green on a throwaway worktree', auto: false }, reader.key, T0 + 10000);
  assert.equal(done.status, 200, done.say || done.error);
  const closed = DB.raw.prepare('SELECT state, note FROM void_queue WHERE id = ?').get(rev.id);
  assert.equal(closed.state, 'done');
  assert.match(closed.note, /^done by team:reader · pass/);

  // on that recorded pass, with the runner's gates green, the change is ready to land
  DB.raw.prepare("UPDATE void_proposals SET state = 'checking', verdict = 'gates passed on a throwaway worktree' WHERE id = ?").run(hand.proposal);
  const proposal = DB.raw.prepare('SELECT * FROM void_proposals WHERE id = ?').get(hand.proposal);
  assert.equal(readyToLand(proposal, closed), true);
});

test('the judgment gate still fails closed when no model answers', async () => {
  const j = await judgeDiff(DIFF, { env: {}, fetchFn: async () => { throw new Error('offline'); } });
  assert.equal(j.pass, false);
  assert.match(j.why, /no free model/);
});
