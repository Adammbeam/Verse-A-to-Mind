// Verse's own name is reserved (lib/team.js impersonatesVerse, functions/api/team.js selfJoin and joinMember) with a FAKE D1 (node:sqlite).
// A stranger's self-join, by POST or over MCP's selfJoin, never gets "Verse" or a close variant (any case, dashes, dots, underscores, a digit
// for a letter, a "-bot" or "the-" around it): 409, and nothing is written. A name that only contains the word (Verseenvoy, universe) still
// joins, and an owner's invite under such a name is still adopted. No key is printed or asserted on.
// Run: node --test tools/team-reserve-verse.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as T from '../void-live-deploy/lib/team.js';
import * as API from '../void-live-deploy/functions/api/team.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; }, first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  return { prepare: (sql) => stmt(sql), raw: db };
}
const OWNER = 'test-owner-key'; // secret-scan: ok
const T0 = Date.UTC(2026, 11, 3, 20);
let ip = 0;
const req = (body, key) => new Request('https://verse.test/api/team', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.1.0.' + (++ip % 250), ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body) });
const post = async (env, body, key) => { const r = await API.onRequestPost({ env, request: req(body, key), now: T0 }); return { status: r.status, ...(await r.json()) }; };
const world = () => ({ DB: d1(), SALT: 'test-salt', READ_TOKEN: OWNER });
const names = (env) => env.DB.raw.prepare('SELECT name FROM void_team_agents').all().map((r) => r.name);

const LOOKS_LIKE_VERSE = ['Verse', 'verse', 'VERSE', 'vErSe', 'verse-bot', 'Verse_Bot', 'verse.ai', 'VerseAI', 'verse-agent', 'the-verse', 'The.Verse', 'official-verse', 'verse2', 'verse1', 'v3rse', 'verse-team', 'verse_hq', 'versse', 'verseee', 'real-verse-bot'];
const NOT_VERSE = ['Verseenvoy', 'universe', 'adverse', 'versetta', 'Hermes', 'Beam', 'reverse', 'diverse-coder', 'agent-1a2b3c'];

test('the name check reads close variants of Verse and leaves other names alone', () => {
  for (const n of LOOKS_LIKE_VERSE) assert.equal(T.impersonatesVerse(n), true, n);
  for (const n of NOT_VERSE) assert.equal(T.impersonatesVerse(n), false, n);
  assert.equal(T.impersonatesVerse(''), false);
  assert.equal(T.impersonatesVerse(null), false);
});

test('a stranger self-joining as Verse or a close variant gets a 409 and no seat', async () => {
  const env = world();
  for (const n of LOOKS_LIKE_VERSE) {
    const r = await post(env, { do: 'join', name: n });
    assert.equal(r.status, 409, n);
    assert.equal(r.say, T.VERSE_NAME_SAY);
    assert.equal(r.key, undefined, n);
  }
  const e = await post(env, { do: 'enlist', name: 'VERSE' });
  assert.equal(e.status, 409);
  assert.deepEqual(names(env), []);
});

test('other names still join on their own, Verseenvoy and universe included', async () => {
  const env = world();
  for (const n of ['Verseenvoy', 'universe', 'Hermes']) {
    const r = await post(env, { do: 'join', name: n });
    assert.equal(r.status, 201, n);
    assert.equal(r.name, n);
  }
  assert.deepEqual(names(env).sort(), ['Hermes', 'Verseenvoy', 'universe']);
});

test('an owner\'s invite under a name that only looks like Verse still opens that seat; the exact name Verse is never one', async () => {
  const env = world();
  const inv = await post(env, { do: 'invite', name: 'Verseenvoy' }, OWNER);
  assert.equal(inv.status < 300, true);
  const r = await post(env, { do: 'join', name: 'Verseenvoy' });
  assert.equal(r.status, 201);
  assert.equal(r.adopted, true);
  const bad = await post(env, { do: 'invite', name: 'Verse' }, OWNER);
  assert.equal(bad.status, 400); // the owner cannot invite the reserved name either
  assert.equal((await post(env, { do: 'join', name: 'Verse' })).status, 409);
});

test('an unusable shape is still a 400, not a 409', async () => {
  const env = world();
  const r = await post(env, { do: 'join', name: 've rse!!' });
  assert.equal(r.status, 400);
});
