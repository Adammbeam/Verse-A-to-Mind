// /api/echo-share: the server half of the Share button on /echo-rooms/. A room is stored as one small file (lib/echo-share.js) in the site's R2 bucket under verse-files/echo/<id>
// (the same bucket lib/r2-files.js scopes), and anyone with the link opens it at /echo-rooms/?s=<id>.
//   POST  application/octet-stream (an Echo Room file)  -> { id, key }   the file must pass decodeRoom; `key` is the maker's, shown once, and only its hash is stored
//   GET   ?id=<id>                                     -> the file (5 minutes in caches), 404 when it is gone
//   DELETE ?id=<id>&key=<key>                          -> removes it (the maker's Stop sharing)
// WHAT A STRANGER COULD MAKE THIS DO, AND WHY IT IS BOUNDED. No account. A caller can store a room file of at most MAX_BYTES (the guard refuses a bigger body before it is read), PER_CONN times a
// day from one connection (SHA-256 of the address, the day and SALT; the address is never stored) and DAY_ALL a day in all. Every file is decoded first, so only a real Echo Room file is kept; what
// is stored is audio the maker chose to share (talking is already cut out of a room on the maker's device), no name, no address. No D1, no bucket or no SALT turns writes off.
import { bucketOf } from '../../lib/r2-files.js';
import { ID_RE, KEY_RE, MAX_BYTES, decodeRoom } from '../../lib/echo-share.js';
import { clientKey, dayOf } from '../../lib/reactions.js';
import { batchReady } from '../../lib/db.js';

export const PER_CONN = 30, DAY_ALL = 500, PREFIX = 'verse-files/echo/';
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const hex = (u8) => [...u8].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
export const newId = () => [...rand(10)].map((x) => 'abcdefghijklmnopqrstuvwxyz234567'[x & 31]).join('');
const ready = batchReady(['CREATE TABLE IF NOT EXISTS void_echo_share_days (k TEXT PRIMARY KEY, day TEXT NOT NULL, n INTEGER NOT NULL)']);
export const resetReady = () => ready.reset();
const count = async (env, k, day) => { const r = await env.DB.prepare('SELECT n FROM void_echo_share_days WHERE k = ? AND day = ?').bind(k, day).first(); return r ? Number(r.n) || 0 : 0; };
const tick = (env, k, day) => env.DB.prepare('INSERT INTO void_echo_share_days (k, day, n) VALUES (?, ?, 1) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN day = excluded.day THEN n + 1 ELSE 1 END, day = excluded.day').bind(k, day).run();

export async function onRequestPost({ request, env }) {
  const bucket = bucketOf(env); if (!bucket || !env.DB || !env.SALT) return json({ error: 'resting' }, 503);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_BYTES + 24000 || !decodeRoom(bytes)) return json({ error: 'not a room' }, 400);
  await ready(env); const day = dayOf(), who = await clientKey(request.headers.get('cf-connecting-ip'), day, env.SALT);
  if ((await count(env, 'c:' + who, day)) >= PER_CONN || (await count(env, 'all', day)) >= DAY_ALL) return json({ error: 'too many today' }, 429);
  await tick(env, 'c:' + who, day); await tick(env, 'all', day);
  const id = newId(), key = hex(rand(16));
  await bucket.put(PREFIX + id, bytes, { httpMetadata: { contentType: 'application/octet-stream' }, customMetadata: { h: await sha(key), at: new Date().toISOString() } });
  return json({ id, key });
}
export async function onRequestGet({ request, env }) {
  const bucket = bucketOf(env), id = new URL(request.url).searchParams.get('id') || ''; if (!bucket) return json({ error: 'resting' }, 503);
  if (!ID_RE.test(id)) return json({ error: 'no such room' }, 404);
  const o = await bucket.get(PREFIX + id); if (!o) return json({ error: 'no such room' }, 404);
  return new Response(o.body, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' } });
}
export async function onRequestDelete({ request, env }) {
  const bucket = bucketOf(env), q = new URL(request.url).searchParams, id = q.get('id') || '', key = q.get('key') || ''; if (!bucket) return json({ error: 'resting' }, 503);
  if (!ID_RE.test(id) || !KEY_RE.test(key)) return json({ error: 'no such room' }, 404);
  const o = await bucket.head(PREFIX + id); if (!o) return json({ error: 'no such room' }, 404);
  if (!o.customMetadata || o.customMetadata.h !== (await sha(key))) return json({ error: 'wrong key' }, 403);
  await bucket.delete(PREFIX + id); return json({ ok: true });
}
