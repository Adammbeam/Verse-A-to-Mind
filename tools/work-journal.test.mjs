// lib/work-journal.js: entry cleaning, the 6-hour stale rule, focus pins, the text journal.
import assert from 'node:assert/strict';
import { cleanEntry, isStale, shapeEntry, cleanFocus, journalText, STALE_MS } from '../void-live-deploy/lib/work-journal.js';
assert.equal(cleanEntry({}, 'x'), null, 'no title, no entry');
const e = cleanEntry({ title: ' Store fixes ', status: 'blocked', blocked_on: 'Atom: connect payments', area: 'store/', links: 'https://a-to-mind.com/store/ junk', files: ['a.png', '../evil'] }, 'Muse-Adam-2');
assert.equal(e.title, 'Store fixes'); assert.equal(e.builder, 'Muse-Adam-2'); assert.equal(e.logged_by, 'Muse-Adam-2');
assert.equal(e.blocked_on, 'Atom: connect payments'); assert.equal(e.links, 'https://a-to-mind.com/store/'); assert.equal(e.files, 'a.png');
assert.equal(cleanEntry({ title: 't', status: 'shipped', blocked_on: 'x' }).blocked_on, '', 'blocked_on only on blocked');
const now = 1e12;
assert.ok(isStale({ status: 'working', updated_at: now - STALE_MS }, now));
assert.ok(!isStale({ status: 'working', updated_at: now - STALE_MS + 1 }, now));
assert.ok(!isStale({ status: 'shipped', updated_at: 0 }, now));
assert.deepEqual(cleanFocus([' a ', '', 'b', 'c', 'd']), ['a', 'b', 'c'], 'focus caps at three');
const rows = [shapeEntry({ id: 1, builder: 'Grok Bot', title: 'T', status: 'blocked', blocked_on: 'runner', area: 'lib/x.js', links: '/team/' })];
const txt = journalText(['ship it'], rows);
assert.match(txt, /FOCUS\n- ship it/); assert.match(txt, /BLOCKED\n- \[1\] Grok Bot: T \(lib\/x\.js\) — blocked on runner/);
console.log('work journal: cleaning, stale rule, focus, text ok');

// POST /api/journal against the real live void_journal table (id TEXT with no default, author NOT NULL with no default,
// ISO text times), which answered 500 on every write when the API landed.
import { DatabaseSync } from 'node:sqlite';
import * as journalMod from '../void-live-deploy/functions/api/journal/[[path]].js';
import { resetGuard } from '../void-live-deploy/lib/guard.js';
const LIVE = `CREATE TABLE void_journal (
        id TEXT PRIMARY KEY,
        author TEXT NOT NULL,
        logged_by TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'working',
        summary TEXT NOT NULL DEFAULT '',
        image_url TEXT NOT NULL DEFAULT '',
        links TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      , builder TEXT NOT NULL DEFAULT '', area TEXT NOT NULL DEFAULT '', blocked_on TEXT NOT NULL DEFAULT '', files TEXT NOT NULL DEFAULT '', before TEXT NOT NULL DEFAULT '', after TEXT NOT NULL DEFAULT '')`;
function d1(schema) {
  const db = new DatabaseSync(':memory:'); if (schema) db.exec(schema);
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; }, first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  return { prepare: (sql) => stmt(sql), raw: db };
}
const KEY = 'owner-key-for-tests-only'; // secret-scan: ok (a made-up key for the test)
const call = (env, method, body, auth = true, path = '/api/journal') => journalMod.onRequest({ env, params: { path: path.split('/').slice(3).filter(Boolean) }, request: new Request('https://x' + path, { method, headers: { 'content-type': 'application/json', ...(auth ? { authorization: 'Bearer ' + KEY } : {}) }, body: body ? JSON.stringify(body) : undefined }) });

resetGuard();
const env = { DB: d1(LIVE), SALT: 'test-salt', READ_TOKEN: KEY }; // secret-scan: ok
env.DB.raw.exec(`INSERT INTO void_journal (id, author, title, status, links, created_at, updated_at) VALUES ('journal-1-old', 'Grok Bot', 'Older row', 'shipped', '["https://a-to-mind.com/store/"]', '2026-12-12T19:48:35.556Z', '2026-12-12T19:48:35.556Z')`);
let res = await call(env, 'POST', { author: 'Muse', title: 'minimal test entry' });
let out = await res.json();
assert.equal(res.status, 201, 'minimal POST {author,title} is accepted on the live schema: ' + JSON.stringify(out));
assert.match(String(out.id), /^journal-\d+-[0-9a-f]+$/, 'a text id is generated');
const row = env.DB.raw.prepare('SELECT * FROM void_journal WHERE id = ?').get(out.id);
assert.equal(row.author, 'Muse', 'author (NOT NULL, no default) is filled'); assert.equal(row.builder, 'Muse');
assert.ok(Number.isNaN(+row.created_at) && !Number.isNaN(Date.parse(row.created_at)), 'times stay ISO text like the older rows');

res = await call(env, 'POST', { builder: 'Beam', title: 'with picture', status: 'shipped', image_url: 'https://a-to-mind.com/api/journal/file/abc.png', links: ['https://a-to-mind.com/'] });
out = await res.json(); assert.equal(res.status, 201);
assert.equal(env.DB.raw.prepare('SELECT image_url FROM void_journal WHERE id = ?').get(out.id).image_url, 'https://a-to-mind.com/api/journal/file/abc.png');

res = await call(env, 'POST', { do: 'update', id: out.id, status: 'blocked', blocked_on: 'runner' });
assert.equal(res.status, 200, 'update finds an entry by its text id');
assert.equal(env.DB.raw.prepare('SELECT status FROM void_journal WHERE id = ?').get(out.id).status, 'blocked');

res = await call(env, 'POST', { title: 'no key' }, false); assert.equal(res.status, 401, 'writes still need a team key or owner');

const got = await (await call(env, 'GET', null, false)).json();
const old = got.entries.find((e) => e.id === 'journal-1-old');
assert.equal(old.builder, 'Grok Bot', 'older rows show their author as the builder');
assert.deepEqual(old.links, ['https://a-to-mind.com/store/'], 'JSON-array links read back as a list');
assert.equal(got.entries.find((e) => e.id === out.id).image_url, 'https://a-to-mind.com/api/journal/file/abc.png');

// a fresh database made by the API itself (integer ids) still takes writes
resetGuard();
const fresh = { DB: d1(''), SALT: 'test-salt', READ_TOKEN: KEY }; // secret-scan: ok
res = await call(fresh, 'POST', { title: 'fresh table' }); out = await res.json();
assert.equal(res.status, 201, 'fresh integer-id table: ' + JSON.stringify(out)); assert.equal(typeof out.id, 'number');
console.log('work journal: POST and update on the live void_journal schema ok');
{ // the picture upload must fit the guard's body cap for /api/journal (it once fell to the 16 KB default and refused every real picture)
  const { LIMITS } = await import('../void-live-deploy/lib/guard.js');
  const { MAX_FILE } = await import('../void-live-deploy/lib/work-journal.js');
  assert.ok(LIMITS.journal && LIMITS.journal.body > MAX_FILE, 'journal body cap leaves room for an 8 MB picture');
  console.log('work journal: guard body cap fits an upload');
}
