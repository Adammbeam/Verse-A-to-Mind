// Echo Rooms share: the file format (lib/echo-share.js) and the route (functions/api/echo-share.js, with a FAKE bucket and a FAKE D1). Run: node --test tools/echo-share.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as route from '../void-live-deploy/functions/api/echo-share.js';
import * as S from '../void-live-deploy/lib/echo-share.js';
import { pack, unpack } from '../void-live-deploy/lib/echo-store.js';

const tone = (n, f, rate) => Float32Array.from({ length: n }, (_, i) => 0.5 * Math.sin(2 * Math.PI * f * i / rate));
const room = () => ({ rate: 48000, seconds: 3, seed: 4000000000, hour: 9.5, voice: [[1, 2]], voices: false, spans: [[0, 3]], bed: tone(48000 * 3, 220, 48000),
  things: [{ t0: 1, t1: 1.5, peak: 0.4, label: 'Cat', x: 1.2, z: 2, clip: tone(24000, 600, 48000) }, { t0: 2, t1: 2.2, peak: 0.1, x: 0, z: 1, clip: tone(9600, 300, 48000) }] });
const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { db.prepare(sql).run(...a); return {}; }, first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }), _run: () => db.prepare(sql).run(...a) });
  return { prepare: (sql) => stmt(sql), batch: async (list) => { list.forEach((s) => s._run()); return []; } };
}
function r2() {
  const m = new Map();
  return { m, put: async (k, v, o) => { m.set(k, { v: new Uint8Array(v), meta: (o && o.customMetadata) || {} }); }, get: async (k) => (m.has(k) ? { body: m.get(k).v } : null),
    head: async (k) => (m.has(k) ? { customMetadata: m.get(k).meta } : null), delete: async (k) => { m.delete(k); } };
}
const world = () => { route.resetReady(); return { DB: d1(), FILMS: r2(), SALT: 'test-salt' }; }; // secret-scan: ok (a made-up salt for the test)
let ipN = 0; const call = (env, method, { q = '', body, ip = '203.0.113.' + (++ipN % 250) } = {}) => route['onRequest' + method[0] + method.slice(1).toLowerCase()]({ request: new Request('https://verse.test/api/echo-share' + q, { method, headers: { 'cf-connecting-ip': ip }, ...(body ? { body } : {}) }), env });

test('a room becomes bytes and comes back the same room: sounds, names, places, seed (to 8-bit mu-law at 16 kHz)', () => {
  const r = room(), f = S.encodeRoom(r), u = S.decodeRoom(f);
  assert.ok(f.length < 140000, 'a 3 s room is small: ' + f.length); assert.equal(u.rate, 16000); assert.equal(u.seed, 4000000000); assert.equal(u.hour, 9.5); assert.deepEqual(u.voice, [[1, 2]]);
  assert.equal(u.things.length, 2); assert.equal(u.things[0].label, 'Cat'); assert.equal(u.things[1].label, null); assert.equal(u.things[0].x, 1.2); assert.equal(u.things[0].z, 2);
  assert.ok(u.bed.length === 48000, 'the bed is 3 s at 16 kHz'); assert.ok(Math.abs(rms(u.bed) - rms(r.bed)) < 0.03, 'the loudness is kept: ' + rms(u.bed) + ' vs ' + rms(r.bed));
  assert.ok(Math.abs(rms(u.things[0].clip) - rms(r.things[0].clip)) < 0.03);
});
test('mu-law keeps a quiet sound quiet and a loud one loud, and signs', () => { const x = Float32Array.from([0, 0.001, -0.001, 0.5, -0.5, 1, -1]), y = S.fromMu(S.toMu(x)); for (let i = 0; i < x.length; i++) assert.ok(Math.abs(x[i] - y[i]) < Math.max(0.0015, Math.abs(x[i]) * 0.07), i + ': ' + x[i] + ' ' + y[i]); });
test('a saved room (lib/echo-store.js) shares: pack, unpack, encode, decode', () => { const u = S.decodeRoom(S.encodeRoom(unpack(pack(room(), 'a', 1)))); assert.equal(u.things.length, 2); assert.equal(u.seconds, 3); });
test('a room too long for the limit drops to 8 kHz, and a room that cannot fit even that is null', () => {
  const big = { ...room(), rate: 48000, bed: new Float32Array(48000 * 59), things: [] }; const f = S.encodeRoom(big); assert.ok(f.length < S.MAX_BYTES); assert.equal(S.decodeRoom(f).rate, 16000);
  const huge = { ...big, bed: new Float32Array(48000 * 400) }; assert.equal(S.encodeRoom(huge), null);
});
test('decodeRoom refuses anything that is not exactly a room file', () => {
  const f = S.encodeRoom(room()); assert.ok(S.decodeRoom(f)); assert.equal(S.decodeRoom(f.subarray(0, f.length - 1)), null, 'short'); assert.equal(S.decodeRoom(new Uint8Array([...f, 0])), null, 'long');
  const bad = f.slice(); bad[0] = 88; assert.equal(S.decodeRoom(bad), null, 'marker'); assert.equal(S.decodeRoom(new Uint8Array(30)), null); assert.equal(S.decodeRoom(null), null);
  const evil = (h) => { const e = new TextEncoder().encode(JSON.stringify(h)), o = new Uint8Array(7 + e.length + 20000); o.set(new TextEncoder().encode('ER1')); new DataView(o.buffer).setUint32(3, e.length); o.set(e, 7); return o; };
  assert.equal(S.decodeRoom(evil({ v: 1, rate: 16000, bed: 16000, things: [{ n: -5 }] })), null); assert.equal(S.decodeRoom(evil({ v: 2, rate: 16000, bed: 16000, things: [] })), null);
  assert.equal(S.decodeRoom(evil({ v: 1, rate: 99, bed: 16000, things: [] })), null);
  const u = S.decodeRoom(S.encodeRoom({ ...room(), things: [{ ...room().things[0], label: '<script>alert(1)</script>' }] })); assert.equal(u.things[0].label, 'scriptalert1script');
});
test('the route: POST stores a room, GET gives the same bytes back, only the maker\'s key deletes it', async () => {
  const env = world(), f = S.encodeRoom(room()); const p = await call(env, 'POST', { body: f }); assert.equal(p.status, 200); const { id, key } = await p.json();
  assert.match(id, S.ID_RE); assert.match(key, S.KEY_RE); assert.ok(![...env.FILMS.m.values()].some((o) => JSON.stringify(o.meta).includes(key)), 'the key itself is never stored');
  const g = await call(env, 'GET', { q: '?id=' + id }); assert.equal(g.status, 200); assert.deepEqual(new Uint8Array(await g.arrayBuffer()), f); assert.ok(S.decodeRoom(new Uint8Array(f)));
  assert.equal((await call(env, 'DELETE', { q: '?id=' + id + '&key=' + '0'.repeat(32) })).status, 403); assert.equal((await call(env, 'GET', { q: '?id=' + id })).status, 200);
  assert.equal((await call(env, 'DELETE', { q: '?id=' + id + '&key=' + key })).status, 200); assert.equal((await call(env, 'GET', { q: '?id=' + id })).status, 404);
});
test('the route refuses what is not a room, bad ids, and too many a day; no bucket or no salt means resting', async () => {
  const env = world(); assert.equal((await call(env, 'POST', { body: new TextEncoder().encode('hello world, not a room at all') })).status, 400);
  assert.equal((await call(env, 'GET', { q: '?id=../../x' })).status, 404); assert.equal((await call(env, 'GET', { q: '?id=aaaaaaaaaa' })).status, 404); assert.equal((await call(env, 'GET')).status, 404);
  const f = S.encodeRoom(room()); for (let i = 0; i < route.PER_CONN; i++) assert.equal((await call(env, 'POST', { body: f, ip: '198.51.100.7' })).status, 200);
  assert.equal((await call(env, 'POST', { body: f, ip: '198.51.100.7' })).status, 429); assert.equal((await call(env, 'POST', { body: f, ip: '198.51.100.8' })).status, 200, 'another connection is not blocked');
  assert.equal((await call({ ...world(), SALT: '' }, 'POST', { body: f })).status, 503); assert.equal((await call({ DB: d1(), SALT: 'x' }, 'GET', { q: '?id=aaaaaaaaaa' })).status, 503);
});
