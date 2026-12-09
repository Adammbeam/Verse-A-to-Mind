// Builder seats (functions/code/seats.js, lib/codestore.js builderBlocked): the owner's existing key issues a team seat,
// the token is stored only as a hash, and that seat can push cr/<name>/<slug> and not main.
// Run: node --test tools/codestore-seat.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as C from '../void-live-deploy/lib/codestore.js';
import { onRequest as code } from '../void-live-deploy/functions/code/[[path]].js';
import { onRequest as seats } from '../void-live-deploy/functions/code/seats.js';
import { whoIs } from '../void-live-deploy/functions/api/team.js';

const OWNER = 'test-owner-key'; // secret-scan: ok
const ZERO = '0'.repeat(40);
function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; }, first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  return { prepare: (sql) => stmt(sql) };
}
function r2() {
  const m = new Map();
  return { head: async (k) => (m.has(k) ? { size: m.get(k).length } : null), get: async (k) => (m.has(k) ? { size: m.get(k).length, body: m.get(k) } : null), put: async (k, v) => { m.set(k, Buffer.from(v)); } };
}
const env = () => ({ DB: d1(), CODE: r2(), READ_TOKEN: OWNER, SALT: 's' }); // secret-scan: ok
const bearer = (token) => ({ authorization: 'Bearer ' + token });
const seatReq = (method, body, token = OWNER) => new Request('http://x/code/seats', { method, headers: { ...bearer(token), 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
const refReq = (token, ref) => new Request('http://x/code/verse.git/refs', { method: 'POST', headers: { ...bearer(token), 'content-type': 'application/json' }, body: JSON.stringify({ ref, old: ZERO, new: 'ab'.repeat(20), packs: [] }) });

test('a builder seat is refused on main and on another seat\'s change request', () => {
  const me = { kind: 'agent', agent: { role: 'builder', name: 'cloud-agent' } };
  assert.equal(C.builderBlocked({ kind: 'owner' }, 'refs/heads/main'), null);
  assert.equal(C.builderBlocked({ kind: 'agent', agent: { role: 'agent', name: 'muse' } }, 'refs/heads/main'), null);
  assert.equal(C.builderBlocked(me, 'refs/heads/cr/cloud-agent/fix-1'), null);
  assert.equal(C.builderBlocked(me, 'refs/heads/main').why, 'builder-scope');
  assert.equal(C.builderBlocked(me, 'refs/heads/cr/cloud-agent').why, 'builder-scope');
  assert.equal(C.builderBlocked(me, 'refs/heads/cr/other/fix-1').why, 'builder-scope');
});

test('the owner issues a hashed seat, a stranger cannot, and the seat cannot move main', async () => {
  const e = env();
  const stranger = await seats({ request: seatReq('POST', { do: 'issue', name: 'cloud-agent' }, 'nope'), env: e }); // secret-scan: ok
  assert.equal(stranger.status, 401);
  assert.equal((await stranger.json()).why, 'key-not-a-member');
  const issued = await seats({ request: seatReq('POST', { do: 'issue', name: 'cloud-agent' }), env: e });
  const body = await issued.json();
  assert.equal(issued.status, 201);
  assert.equal(body.scope, 'cr');
  assert.match(body.token, /^vt1\.[0-9a-f]{12}\.[0-9a-f]{32}$/);
  const row = await e.DB.prepare('SELECT key, role, auto, off FROM void_team_agents WHERE name = ?').bind('cloud-agent').first();
  assert.equal(row.role, 'builder'); assert.equal(row.auto, 0); assert.equal(row.off, 0);
  assert.notEqual(row.key, body.token);
  assert.equal(String(row.key).includes(body.token.split('.')[2]), false, 'the secret is stored as a hash');
  const me = await whoIs(new Request('http://x', { headers: bearer(body.token) }), e);
  assert.equal(me.kind, 'agent'); assert.equal(me.agent.role, 'builder');
  const listed = await (await seats({ request: seatReq('GET'), env: e })).json();
  assert.equal(listed.seats.length, 1);
  assert.equal(JSON.stringify(listed).includes(body.token.split('.')[2]), false, 'the list has no token');
  const push = (ref) => code({ request: refReq(body.token, ref), env: e, params: { path: 'verse.git/refs'.split('/') }, fetchFn: async () => new Response('', { status: 503 }) });
  const main = await push('refs/heads/main');
  assert.equal(main.status, 403); assert.equal((await main.json()).why, 'builder-scope');
  const other = await push('refs/heads/cr/other/fix-1');
  assert.equal(other.status, 403);
  const own = await push('refs/heads/cr/cloud-agent/fix-1');
  assert.equal(own.status, 200, 'its own change request is accepted');
  const again = await (await seats({ request: seatReq('POST', { do: 'issue', name: 'cloud-agent' }), env: e })).json();
  assert.equal(again.rotated, true);
  assert.notEqual(again.token, body.token);
  assert.equal(await whoIs(new Request('http://x', { headers: bearer(body.token) }), e), null, 'the rotated token stops');
  assert.equal((await whoIs(new Request('http://x', { headers: bearer(again.token) }), e)).agent.name, 'cloud-agent');
  await e.DB.prepare("INSERT INTO void_team_agents (id, name, about, key, joined, seen, auto, role) VALUES ('0123456789ab', 'muse-adam', '', 'hash', 1, 1, 1, 'agent')").run();
  const clash = await seats({ request: seatReq('POST', { do: 'issue', name: 'muse-adam' }), env: e });
  assert.equal(clash.status, 409);
  const revoked = await seats({ request: seatReq('POST', { do: 'revoke', name: 'cloud-agent' }), env: e });
  assert.equal(revoked.status, 200);
  assert.equal(await whoIs(new Request('http://x', { headers: bearer(again.token) }), e), null, 'revoke clears the hash');
  const gone = await seats({ request: seatReq('POST', { do: 'revoke', name: 'muse-adam' }), env: e });
  assert.equal(gone.status, 404, 'revoke does not remove an ordinary seat');
});
