// Build notes and web push: a new commit writes one note, the same commit stays quiet, the signing key is
// created once in D1, and a saved subscription receives an aes128gcm body that decrypts to the note.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { entriesForBuild, noticeText, currentBuild, noticeNewBuild, pushPublicKey, saveSub, encryptBody, b64urlToBytes, listNotices } from '../void-live-deploy/lib/build-notice.js';
import { onRequestGet, onRequestPost } from '../void-live-deploy/functions/api/build-updates.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; }, all: async () => ({ results: db.prepare(sql).all(...a) }), first: async (col) => { const r = db.prepare(sql).get(...a) || null; return col ? (r ? r[col] : null) : r; } });
  return { raw: db, prepare: (sql) => stmt(sql) };
}
const cat = (...parts) => { const n = parts.reduce((s, p) => s + p.length, 0), o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; };
async function hkdfBits(ikm, salt, info, len) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8));
}
async function decrypt(body, priv, auth, userPub) {
  const salt = body.slice(0, 16), idlen = body[20], asPub = body.slice(21, 21 + idlen), cipher = body.slice(21 + idlen);
  const asKey = await crypto.subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, priv, 256));
  const ikm = await hkdfBits(shared, auth, cat(new TextEncoder().encode('WebPush: info\0'), userPub, asPub), 32);
  const cek = await hkdfBits(ikm, salt, new TextEncoder().encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdfBits(ikm, salt, new TextEncoder().encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aes, cipher));
  let i = plain.length;
  while (i > 0 && plain[i - 1] === 0) i--;
  if (!i || plain[i - 1] !== 2) throw new Error('pad');
  return new TextDecoder().decode(plain.slice(0, i - 1));
}

const NOW = Date.parse('2026-12-10T17:00:00Z');
const OLD = { at: '2026-01-01T00:00:00Z', what: 'An old line that must stay out of the note.' };
const NEW = { at: '2026-12-10T16:00:00Z', what: 'The updates page tells the owner a build went live.' };

test('the first note uses recent changelog lines, and a repeat of the same build is quiet', async () => {
  assert.deepEqual(entriesForBuild([OLD, NEW], '', NOW).map((e) => e.at), [NEW.at]);
  assert.equal(entriesForBuild([OLD, NEW], '2026-12-10T16:00:00Z', NOW).length, 0);
  assert.match(noticeText([NEW], '2026-12-10T17:00:00Z'), /updates page/);
  assert.match(noticeText([NEW], '2026-12-10T17:00:00Z'), /Went live 2026-12-10 17:00 UTC/);
  const env = { DB: d1(), CF_PAGES_COMMIT_SHA: 'abc123def456' };
  assert.equal(await currentBuild(env), 'abc123def456');
  const posts = [];
  const fetchFn = async (url, init) => { posts.push({ url, init }); return new Response('', { status: 201 }); };
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const sub = { endpoint: 'https://push.example/v1/s', keys: { p256dh: Buffer.from(pub).toString('base64url'), auth: Buffer.from(auth).toString('base64url') } };
  assert.equal(await saveSub(env, { endpoint: 'http://nope', keys: sub.keys }), false);
  assert.equal(await saveSub(env, sub), true);
  const a = await noticeNewBuild(env, { now: NOW, entries: [OLD, NEW], fetchFn });
  assert.equal(a.fresh, true);
  assert.match(a.text, /updates page/);
  assert.doesNotMatch(a.text, /old line/i);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].init.headers['content-encoding'], 'aes128gcm');
  assert.match(posts[0].init.headers.authorization, /^vapid t=/);
  const msg = JSON.parse(await decrypt(new Uint8Array(posts[0].init.body), pair.privateKey, auth, pub));
  assert.equal(msg.title, 'Verse shipped');
  assert.match(msg.body, /updates page/);
  assert.equal(msg.url, '/updates/');
  const b = await noticeNewBuild(env, { now: NOW + 1000, entries: [OLD, NEW], fetchFn });
  assert.equal(b.fresh, false);
  assert.equal(posts.length, 1, 'the same build does not push again');
  const key1 = await pushPublicKey(env);
  const key2 = await pushPublicKey({ DB: env.DB, CF_PAGES_COMMIT_SHA: 'fff' });
  assert.equal(key1, key2);
  assert.equal(key1.includes('"d"'), false);
  env.CF_PAGES_COMMIT_SHA = 'bbbbbbbbbbbb';
  const c = await noticeNewBuild(env, { now: NOW + 7200e3, entries: [OLD, NEW, { at: '2026-12-10T18:00:00Z', what: 'A second ship landed.' }], fetchFn });
  assert.equal(c.fresh, true);
  assert.match(c.text, /second ship/);
  assert.doesNotMatch(c.text, /updates page/);
  const notes = await listNotices(env);
  assert.equal(notes.length, 2);
  assert.match(notes[0].text, /second ship/);
});

test('the route is owner-only and stores a subscription', async () => {
  const env = { DB: d1(), READ_TOKEN: 'owner-test', CF_PAGES_COMMIT_SHA: 'cccccccccccc' };
  const open = await onRequestGet({ request: new Request('https://a-to-mind.com/api/build-updates'), env });
  assert.equal(open.status, 401);
  const owner = new Request('https://a-to-mind.com/api/build-updates', { headers: { authorization: 'Bearer owner-test' } });
  const got = await onRequestGet({ request: owner, env });
  assert.equal(got.status, 200);
  const body = await got.json();
  assert.equal(body.notices.length, 1);
  assert.match(body.publicKey, /^[A-Za-z0-9_-]+$/);
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url');
  const auth = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
  const post = await onRequestPost({ request: new Request('https://a-to-mind.com/api/build-updates', { method: 'POST', headers: { authorization: 'Bearer owner-test', 'content-type': 'application/json' }, body: JSON.stringify({ subscription: { endpoint: 'https://push.example/s2', keys: { p256dh: pub, auth } } }) }), env });
  assert.equal(post.status, 200);
  const stranger = await onRequestPost({ request: new Request('https://a-to-mind.com/api/build-updates', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }), env });
  assert.equal(stranger.status, 401);
});

test('encryptBody round-trips a short payload', async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const body = await encryptBody(pub, auth, new TextEncoder().encode('{"title":"Verse"}'));
  assert.equal(body[20], 65);
  assert.equal(await decrypt(body, pair.privateKey, auth, pub), '{"title":"Verse"}');
});
