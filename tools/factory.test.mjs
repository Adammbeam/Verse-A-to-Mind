// The software factory (lib/factory.js, functions/api/factory.js, void-cron's daily knock) on a real SQLite. node --test tools/factory.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { collect, plan, jobOf, errorShape, factoryTick, PER_DAY } from '../void-live-deploy/lib/factory.js';
import { onRequestGet, onRequestPost } from '../void-live-deploy/functions/api/factory.js';
import cron from '../void-cron/worker.js';

// D1 on node:sqlite, with first(column) as D1 has it
function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({
    bind: (...b) => stmt(sql, b),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...a).changes) } }),
    all: async () => ({ results: db.prepare(sql).all(...a) }),
    first: async (col) => { const r = db.prepare(sql).get(...a) || null; return col ? (r ? r[col] : null) : r; },
  });
  const batch = async (list) => { const out = []; for (const s of list) out.push(await s.run()); return out; };
  return { prepare: (sql) => stmt(sql), batch, raw: db };
}
const NOW = Date.parse('2026-12-02T12:00:00Z');
const H = (h) => new Date(NOW - h * 3600e3).toISOString();
function seeded() {
  const DB = d1();
  DB.raw.exec(`
    CREATE TABLE void_queue (id TEXT PRIMARY KEY, ask TEXT, target TEXT, state TEXT, note TEXT, at TEXT, updated TEXT);
    CREATE TABLE void_kv (k TEXT PRIMARY KEY, v TEXT);
    CREATE TABLE void_misses (id TEXT, ask TEXT, count INTEGER, first TEXT, last TEXT, fallback TEXT, agent INTEGER);
    CREATE TABLE void_routes (id TEXT PRIMARY KEY, ask TEXT NOT NULL, route TEXT NOT NULL, skill TEXT, model TEXT, outcome TEXT, would TEXT, score REAL, scores TEXT, ms INTEGER, waited INTEGER, count INTEGER NOT NULL, first TEXT NOT NULL, last TEXT NOT NULL);
    CREATE TABLE void_actions (id TEXT PRIMARY KEY, owner TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT, state TEXT NOT NULL, result TEXT, error TEXT, started TEXT NOT NULL, finished TEXT);
    CREATE TABLE void_shortfalls (day TEXT NOT NULL, place TEXT NOT NULL, reason TEXT NOT NULL, n INTEGER NOT NULL, last TEXT NOT NULL, PRIMARY KEY (day, place, reason));`);
  const m = DB.raw.prepare('INSERT INTO void_misses VALUES (?, ?, ?, ?, ?, ?, ?)');
  m.run('1', 'convert a pdf to a word doc', 6, H(30), H(1), 'not built yet', 0);
  m.run('2', 'what is the zorbal index', 9, H(20), H(2), 'none:wikipedia,wiktionary', 0); // every source read, none knew: never a job
  m.run('3', 'agent only ask here', 8, H(20), H(2), 'not built yet', 8); // only visiting agents: quarantined
  m.run('4', 'my key is sk-abcdefghijklmnopqrstuv', 7, H(20), H(2), '', 0); // a key never becomes a job
  m.run('5', 'make a gif', 2, H(10), H(3), '', 0); // under the repeat bar
  m.run('6', 'old ask', 9, H(90), H(80), '', 0); // outside the day
  const r = DB.raw.prepare("INSERT INTO void_routes (id, ask, route, skill, outcome, count, first, last) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  r.run('a', 'weather in lakeland tmrw', 'skill', 'weather', 'gemma', 3, H(20), H(1));
  r.run('b', 'wx lakeland', 'skill', 'weather', 'gemma', 2, H(20), H(1));
  r.run('c', 'plan my week', 'skill', 'today', 'plan:skill', 9, H(20), H(1)); // answered as the skill
  const a = DB.raw.prepare("INSERT INTO void_actions VALUES (?, 'void', ?, NULL, ?, NULL, ?, ?, ?)");
  for (let i = 0; i < 4; i++) a.run('x' + i, 'builder.wake', 'failed', 'the builder answered 50' + i + ' for job ' + (1000 + i), H(i + 1), H(i + 1));
  a.run('y', 'mail.send', 'failed', 'smtp down', H(1), H(1));
  DB.raw.prepare("INSERT INTO void_shortfalls VALUES (?, 'answer', 'error', 5, ?)").run(H(0).slice(0, 10), H(1));
  DB.raw.prepare("INSERT INTO void_shortfalls VALUES (?, 'answer', 'free limit', 50, ?)").run(H(0).slice(0, 10), H(1)); // capacity, not a bug
  return DB;
}
const OWNER = 'o'.repeat(40);
const req = (method) => new Request('https://a-to-mind.com/api/factory', { method, headers: { authorization: 'Bearer ' + OWNER } });

test('error shapes group the same failure and mask secrets', () => {
  assert.equal(errorShape('the builder answered 502 for job 1001'), errorShape('the builder answered 503 for job 1777'));
  assert.ok(!errorShape('token=ghp_abcdefghijklmnopqrstuvwxyz1234 failed').includes('ghp_'));
});

test('collect groups each table, plan keeps only recurring ones under the cap', () => {
  const groups = collect({
    misses: [{ ask: 'convert a pdf to a word doc', count: 6, last: H(1), fallback: 'not built yet' }, { ask: 'weather in lakeland tmrw', count: 4, last: H(1) }],
    routes: [{ ask: 'weather in lakeland tmrw', route: 'skill', skill: 'weather', count: 3, last: H(1) }, { ask: 'wx lakeland', route: 'skill', skill: 'weather', count: 2, last: H(1) }],
    actions: [{ kind: 'builder.wake', error: 'answered 502', n: 4, last: H(1) }],
    shortfalls: [{ place: 'answer', reason: 'error', n: 5, last: H(1) }, { place: 'answer', reason: 'busy', n: 90, last: H(1) }],
  });
  const t = groups.map((g) => g.target).sort();
  assert.deepEqual(t, ['err:answer-error', 'fail:builder-wake-answered-n', 'misread:weather', 'miss:convert-a-pdf-to-a-word-doc']); // the misread ask is not filed twice
  const w = groups.find((g) => g.target === 'misread:weather');
  assert.equal(w.count, 5); assert.equal(w.evidence.length, 2);
  const p = plan(groups, [{ target: 'err:answer-error', state: 'building' }], { perDay: 2 });
  assert.equal(p.file.length, 2); assert.equal(p.file[0].target, 'misread:weather'); // weighted first
  assert.ok(p.skipped.some((s) => s.target === 'err:answer-error' && /open job/.test(s.why)));
  assert.equal(plan(groups, [], { perDay: 3, filedToday: 3 }).file.length, 0);
  assert.ok(plan(groups, [{ target: 'miss:convert-a-pdf-to-a-word-doc', state: 'done' }]).skipped.some((s) => /never queued twice/.test(s.why)));
  const job = jobOf(w);
  assert.ok(job.target.length <= 40 && job.note.length <= 300);
  assert.match(job.note, /^factory: misread ×5/); assert.match(job.note, /evidence "weather in lakeland tmrw" ×3/); assert.match(job.note, /lane: propose-fix/);
});

test('the daily tick files evidence-carrying jobs once a day, deduped and capped', async () => {
  const DB = seeded(), env = { DB, READ_TOKEN: OWNER };
  DB.raw.prepare("INSERT INTO void_queue VALUES ('old', 'fix it', 'err:answer-error', 'queued', '', ?, ?)").run(H(50), H(50)); // already open
  const dry = await factoryTick(env, { now: NOW, dry: true });
  assert.equal(dry.ran, false); assert.equal(DB.raw.prepare('SELECT COUNT(*) n FROM void_queue').get().n, 1); // a dry run writes nothing
  const r = await factoryTick(env, { now: NOW });
  assert.equal(r.filed.length, PER_DAY);
  const jobs = DB.raw.prepare("SELECT * FROM void_queue WHERE id LIKE 'fac-%' ORDER BY id").all();
  const targets = jobs.map((j) => j.target).sort();
  assert.deepEqual(targets, ['fail:builder-wake-the-builder-answered-', 'misread:weather', 'miss:convert-a-pdf-to-a-word-doc']);
  for (const j of jobs) { assert.equal(j.state, 'queued'); assert.match(j.note, /^factory: /); assert.match(j.note, /evidence /); assert.ok(!/sk-abc|zorbal|agent only|old ask|make a gif/.test(j.note + j.ask)); }
  assert.ok(r.skipped.some((s) => s.target === 'err:answer-error')); // deduped against the open job
  assert.equal(DB.raw.prepare("SELECT COUNT(*) n FROM void_actions WHERE kind = 'queue.add' AND state = 'done'").get().n, PER_DAY); // each with its execution record
  const again = await factoryTick(env, { now: NOW + 3600e3 });
  assert.equal(again.ran, false); assert.match(again.why, /already ran today/);
  // the next day: the same signals, all now open jobs, so nothing new
  const next = await factoryTick(env, { now: NOW + 864e5 - 3600e3 * 2, force: true });
  assert.equal(next.filed.length, 0);
});

test('the route is owner-only; GET plans, POST files', async () => {
  const DB = seeded(), env = { DB, READ_TOKEN: OWNER };
  const realNow = Date.now; Date.now = () => NOW + 3600e3; // the route reads the clock itself; the seed is dated to NOW
  try {
  assert.equal((await onRequestPost({ request: new Request('https://a-to-mind.com/api/factory', { method: 'POST' }), env })).status, 401);
  const g = await (await onRequestGet({ request: req('GET'), env })).json();
  assert.ok(g.plan.length >= 1); assert.equal(DB.raw.prepare("SELECT COUNT(*) n FROM void_queue").get().n, 0);
  const p = await (await onRequestPost({ request: req('POST'), env })).json();
  assert.ok(p.filed.length >= 1);
  } finally { Date.now = realNow; }
});

test('verse-cron knocks the factory on its daily cron and the tick otherwise', async () => {
  const toml = readFileSync(new URL('../void-cron/wrangler.toml', import.meta.url), 'utf8');
  assert.match(toml, /crons = \["\*\/5 \* \* \* \*", "17 6 \* \* \*"\]/);
  const seen = [], real = globalThis.fetch;
  globalThis.fetch = async (u) => { seen.push(String(u)); return new Response('{}'); };
  try {
    await cron.scheduled({ cron: '17 6 * * *', scheduledTime: NOW }, { VOID_OWNER_TOKEN: 't' }, null);
    await cron.scheduled({ cron: '*/5 * * * *', scheduledTime: NOW }, { VOID_OWNER_TOKEN: 't' }, null);
    const res = await cron.fetch(new Request('https://verse-cron.example/factory', { method: 'POST', headers: { authorization: 'Bearer t' } }), { VOID_OWNER_TOKEN: 't' });
    assert.equal(res.status, 200);
  } finally { globalThis.fetch = real; }
  assert.deepEqual(seen, ['https://a-to-mind.com/api/factory', 'https://a-to-mind.com/api/automations/tick', 'https://a-to-mind.com/api/factory']);
});
