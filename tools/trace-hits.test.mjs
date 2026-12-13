// node --test tools/trace-hits.test.mjs: the 5xx / slow-answer counter (void-live-deploy/lib/trace-hits.js) that lib/guard.js calls after each
// /api answer, on an in-memory D1 (node:sqlite). The nightly trace review (a later CR) reads what it counts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { noteHit, kindsOf, routeOf, SLOW_MS } from '../void-live-deploy/lib/trace-hits.js';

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

test('trace hits: only a 5xx or a slow answer is counted, by route name only', async () => {
  assert.deepEqual(kindsOf(200, 100), []);
  assert.deepEqual(kindsOf(502, SLOW_MS + 1), ['5xx', 'slow']);
  assert.equal(routeOf('/api/answer/abc?k=secret'), 'answer');
  assert.equal(routeOf('/api/<script>/x'), '');
  const DB = fakeD1(), env = { DB };
  assert.equal(await noteHit(env, '/api/answer', 200, 50, NOW), 0);
  assert.equal(await noteHit(env, '/api/answer?token=abc', 503, 120, NOW - 600e3), 1); // makes the table on first use
  assert.equal(await noteHit(env, '/api/answer', 500, 9000, NOW - 600e3), 2);
  assert.equal(await noteHit(env, '/api/news', 200, 12000, NOW - 600e3), 1);
  const rows = DB.raw.prepare('SELECT * FROM void_trace_hits ORDER BY route, kind').all();
  assert.deepEqual(rows.map((r) => [r.route, r.kind, r.n, r.max_ms]), [['answer', '5xx', 2, 9000], ['answer', 'slow', 1, 9000], ['news', 'slow', 1, 12000]]);
  assert.ok(!JSON.stringify(rows).includes('token'));
});
