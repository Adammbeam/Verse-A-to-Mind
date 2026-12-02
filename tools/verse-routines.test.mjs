// Verse's own routines (void-live-deploy/lib/verse-routines.js): the schedule, the live watch's judgement, and the clock on a real SQLite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { ROUTINES, slotOf, dueRoutines, watchChecks, runWatch, duplicates, oneLine, routinesTick, missTopics, frontierOf } from '../void-live-deploy/lib/verse-routines.js';

const T0 = Date.UTC(2026, 11, 2, 18, 31); // 1:31 PM in New York

function fakeDb() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE void_queue (id TEXT PRIMARY KEY, ask TEXT, target TEXT, state TEXT, note TEXT, at TEXT, updated TEXT)');
  db.exec('CREATE TABLE void_team_agents (id TEXT PRIMARY KEY, name TEXT, off INTEGER DEFAULT 0, seen INTEGER DEFAULT 0, job TEXT)');
  db.exec("CREATE TABLE void_team_msgs (id INTEGER PRIMARY KEY, channel TEXT, thread INTEGER DEFAULT 0, job TEXT)");
  db.exec("CREATE TABLE void_team_wants (key TEXT PRIMARY KEY, title TEXT, private INTEGER DEFAULT 0, state TEXT, filed INTEGER)");
  db.exec('CREATE TABLE void_misses (id TEXT PRIMARY KEY, ask TEXT, count INTEGER)');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; }, first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  return { db, env: { DB: { prepare: (sql) => stmt(sql) } } };
}

const healthy = async (url, init = {}) => {
  const u = new URL(url), h = new Headers();
  if (u.hostname.startsWith('www.')) { h.set('location', 'https://a-to-mind.com/'); return new Response('', { status: 301, headers: h }); }
  if (u.pathname === '/') return new Response('<input id="input">');
  if (u.pathname === '/tools.json') return new Response('{"tools":[]}');
  if (u.pathname === '/self.json') return Response.json({ open: [{ state: 'open', ask: 'Verse as a tool inside other AIs' }], wishlist: [{ item: 'Stay free', free: 'done 2026-10-25' }, { item: 'A second free model', free: 'not yet' }] });
  if (u.pathname === '/api/mcp') return new Response('{"jsonrpc":"2.0","id":1,"result":{"tools":[{"name":"ask_void"}]}}');
  if (u.pathname === '/api/answer') {
    const ask = JSON.parse(init.body).ask;
    const answer = /time/.test(ask) ? 'It is 1:31 PM' : /2\+2/.test(ask) ? '2 + 2 = 4' : /weather/.test(ask) ? 'Clear, 43 °F' : 'Build a better router for missed asks';
    return Response.json({ answer });
  }
  return new Response('ok');
};

test('every routine has a reason, and the daily ones wait for their hour', () => {
  assert.deepEqual(ROUTINES.map((r) => r.id), ['watch', 'lead', 'lists', 'coordinator', 'think', 'voice']);
  for (const r of ROUTINES) assert.ok(r.does.length > 30, r.id);
  const voice = ROUTINES.find((r) => r.id === 'voice');
  assert.equal(slotOf(voice, Date.UTC(2026, 11, 2, 18, 59)), null, 'voice waits until 19:00 UTC (2 PM in New York)');
  assert.equal(slotOf(voice, Date.UTC(2026, 11, 2, 19, 9)), '2026-12-02');
  const watch = ROUTINES.find((r) => r.id === 'watch');
  assert.notEqual(slotOf(watch, T0), slotOf(watch, T0 + 30 * 60e3), 'a new half hour is a new slot');
});

test('a routine that ran in this slot is not due again', () => {
  const all = dueRoutines({}, T0).map((r) => r.id);
  assert.deepEqual(all, ['watch', 'lead', 'lists', 'coordinator', 'think'], 'voice is not due before 2 PM');
  const state = { watch: slotOf(ROUTINES[0], T0) };
  assert.ok(!dueRoutines(state, T0).some((r) => r.id === 'watch'));
});

test('the watch passes a healthy site and names each broken check', async () => {
  assert.deepEqual((await runWatch(healthy)).broken, []);
  const broken = async (url, init) => (new URL(url).pathname === '/tools.json' ? new Response('{nope') : new URL(url).pathname === '/' && !url.includes('www.') ? new Response('<p>no bar</p>') : healthy(url, init));
  const w = await runWatch(broken);
  assert.deepEqual(w.broken.map((b) => b.id).sort(), ['home', 'tools']);
  assert.equal(w.checked, watchChecks().length);
  const down = await runWatch(async () => { throw new Error('offline'); });
  assert.equal(down.broken.length, w.checked, 'a site that does not answer fails every check');
});

test('duplicates keep the oldest job, and a model reply becomes one clean line', () => {
  assert.deepEqual(duplicates([{ id: 'a', ask: 'Fix the clock' }, { id: 'b', ask: 'fix the  clock!' }, { id: 'c', ask: 'Other' }]), [{ id: 'b', same: 'a' }]);
  assert.equal(oneLine('**Build** a\n\nrouter'), 'Build a router');
});

test('the clock runs each due routine once per slot, files fix jobs once, and logs to the team chat', async () => {
  const { db, env } = fakeDb();
  env.AI = { run: async () => ({ response: 'Study which missed asks share a skill, and test it by the miss count falling.' }) };
  db.prepare("INSERT INTO void_queue VALUES ('q1', 'Fix the clock', 't1', 'queued', '', '2026-12-01', '2026-12-01')").run();
  db.prepare("INSERT INTO void_queue VALUES ('q2', 'fix the clock', 't2', 'queued', '', '2026-12-02', '2026-12-02')").run();
  db.prepare("INSERT INTO void_queue VALUES ('q3', 'Stalled', 't3', 'building', '', '2026-11-01', '2026-11-01')").run();
  db.prepare("INSERT INTO void_misses VALUES ('m1', 'private words about weather tomorrow', 7)").run();
  const said = [];
  const sick = async (url, init) => (new URL(url).pathname === '/llms.txt' ? new Response('gone', { status: 404 }) : healthy(url, init));
  const out = await routinesTick(env, T0, { fetch: sick, say: async (c, body) => said.push([c, body]) });
  assert.deepEqual(Object.keys(out).sort(), ['coordinator', 'lead', 'lists', 'think', 'watch']);
  for (const r of Object.values(out)) assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(out.watch.broken, ['llms']);
  assert.equal(out.coordinator.retired, 1);
  assert.equal(db.prepare("SELECT state FROM void_queue WHERE id = 'q2'").get().state, 'retired');
  assert.equal(db.prepare("SELECT state FROM void_queue WHERE id = 'q3'").get().state, 'queued', 'a stalled build goes back to the queue');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM void_queue WHERE target = 'routine:watch:llms'").get().n, 1);
  assert.deepEqual(out.lead.filed, { frontier: 2, topics: 1, stock: 1 }, 'the open item, the wishlist item not done, the weather topic, and the nearly empty board');
  const topic = db.prepare("SELECT ask FROM void_queue WHERE target = 'routine:lead:topic:weather'").get();
  assert.match(topic.ask, /7 misses across 1 different asks/);
  assert.ok(!topic.ask.includes('private'), 'a visitor\'s words never go on the board');
  assert.ok(said.some(([c, b]) => c === 'work' && /Found 4 new gaps/.test(b)));
  assert.ok(said.some(([c, b]) => c === 'general' && /llms/.test(b)));
  // the same slot again: nothing runs twice
  assert.deepEqual(await routinesTick(env, T0 + 60e3, { fetch: sick, say: async () => null }), {});
  // the next half hour: the watch runs again but does not file a second job while the first is open
  const again = await routinesTick(env, T0 + 30 * 60e3, { fetch: sick, say: async () => null });
  assert.equal(again.watch.filed, 0);
  const row = JSON.parse(db.prepare("SELECT v FROM void_team_crew WHERE k = 'routine:watch'").get().v);
  assert.equal(row.ok, true);
  assert.equal(row.slot, slotOf(ROUTINES[0], T0 + 30 * 60e3));
});

test('missed asks are counted by fixed topics, and only unfinished frontier items are gaps', () => {
  assert.deepEqual(missTopics([{ ask: 'weather in Paris', count: 3 }, { ask: 'rain tomorrow?', count: 2 }, { ask: 'zzz', count: 1 }]), [{ topic: 'weather', misses: 5, asks: 2 }, { topic: 'other', misses: 1, asks: 1 }]);
  assert.deepEqual(frontierOf({ open: [{ state: 'open', ask: 'A' }, { state: 'shipped', ask: 'B' }], wishlist: [{ item: 'C', free: 'done 2026' }, { item: 'D', free: '' }] }).map((g) => g.text), ['A', 'D']);
  assert.deepEqual(frontierOf(null), []);
});

test('a routine that throws is recorded as failed and does not stop the others', async () => {
  const { db, env } = fakeDb();
  db.exec('DROP TABLE void_queue');
  const out = await routinesTick(env, T0, { fetch: healthy });
  assert.equal(out.coordinator.ok, false);
  assert.match(out.coordinator.error, /void_queue/);
  assert.equal(out.watch.ok, true);
});
