// A note for the owner each time a build goes live, plus a phone notification from the installed Verse app.
// The build id is the commit Cloudflare Pages puts on the deployment (CF_PAGES_COMMIT_SHA). That value is already
// on every git build. When it is missing, the id is the shell-file hash the site already publishes (lib/build-id.js).
// The last id sits in D1. A new id writes one note from the changelog lines since the last note, then pushes it
// to every saved subscription. The push signing key is created on first use and kept in that same database.
import { assetBuildId } from './build-id.js';
import { plain } from './layer/whats-new.js';
import { readVersion } from './verse-version.js';

export const SITE = 'https://a-to-mind.com';
const HOUR6 = 6 * 3600e3;
const readyFor = new WeakMap();

const utf8 = (s) => new TextEncoder().encode(s);
const cat = (...parts) => { const n = parts.reduce((s, p) => s + p.length, 0), o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; };
export function b64url(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function b64urlToBytes(s) {
  const t = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '==='.slice((t.length + 3) % 4));
  const o = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i);
  return o;
}
async function hkdfBits(ikm, salt, info, len) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8));
}
const changed = (r) => !!(r && r.meta && r.meta.changes);

function ready(env) {
  if (!env || !env.DB) return Promise.resolve();
  let p = readyFor.get(env.DB);
  if (!p) {
    p = Promise.all([
      env.DB.prepare('CREATE TABLE IF NOT EXISTS void_build_notice (id TEXT PRIMARY KEY, sha TEXT NOT NULL, at TEXT NOT NULL, text TEXT NOT NULL)').run(),
      env.DB.prepare('CREATE TABLE IF NOT EXISTS void_build_state (k TEXT PRIMARY KEY, v TEXT NOT NULL)').run(),
      env.DB.prepare('CREATE TABLE IF NOT EXISTS void_push_sub (id TEXT PRIMARY KEY, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, at TEXT NOT NULL)').run(),
      env.DB.prepare('CREATE TABLE IF NOT EXISTS void_push_key (k TEXT PRIMARY KEY, v TEXT NOT NULL)').run(),
    ]).catch((e) => { readyFor.delete(env.DB); throw e; });
    readyFor.set(env.DB, p);
  }
  return p;
}

/** this deploy's id: the Pages commit when Pages set one, else the shell hash. */
export async function currentBuild(env, origin = SITE) {
  const sha = String((env && env.CF_PAGES_COMMIT_SHA) || '').trim().toLowerCase();
  if (/^[0-9a-f]{7,64}$/.test(sha)) return sha.slice(0, 40);
  try { return (await assetBuildId(env, origin)) || ''; } catch (_) { return ''; }
}

export function whenWords(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso || '') : d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

/** changelog lines that belong to this build. The first sight takes the last six hours, not the whole ledger. */
export function entriesForBuild(all, watermark, now) {
  const cut = watermark ? '' : new Date(now - HOUR6).toISOString();
  return (Array.isArray(all) ? all : [])
    .filter((e) => e && typeof e.at === 'string' && typeof e.what === 'string' && (watermark ? e.at > watermark : e.at >= cut))
    .sort((a, b) => (a.at < b.at ? -1 : 1))
    .slice(-4);
}

/** the note a person reads: what shipped, then when it went live. */
/** the same note, led by the version it shipped in: "Verse 1.199 · ...". Pure. */
export function withVersion(text, version) {
  const v = String(version || '').trim();
  if (!/^\d+\.\d+$/.test(v) || String(text).startsWith('Verse ' + v)) return text;
  const out = 'Verse ' + v + ' · ' + text;
  return out.length > 500 ? out.slice(0, 500).trimEnd() : out;
}

export function noticeText(entries, whenIso) {
  const bits = [];
  for (const e of entries || []) { const line = plain(e.what); if (line) bits.push(line); }
  const body = bits.length ? bits.join(' ') : 'A new build of Verse went live.';
  const text = (body + ' Went live ' + whenWords(whenIso) + '.').replace(/\s+/g, ' ').trim();
  return text.length > 500 ? text.slice(0, 500).trimEnd() : text;
}

const normKey = (s) => String(s || '').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
export function subscriptionOk(sub) {
  const endpoint = sub && typeof sub.endpoint === 'string' ? sub.endpoint : '';
  const keys = sub && sub.keys ? sub.keys : {};
  return /^https:\/\/\S{8,2000}$/.test(endpoint) && /^[A-Za-z0-9_-]{20,200}$/.test(normKey(keys.p256dh)) && /^[A-Za-z0-9_-]{8,100}$/.test(normKey(keys.auth));
}

async function sha256(s) {
  const d = await crypto.subtle.digest('SHA-256', utf8(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** encrypt one push body (aes128gcm, RFC 8291). userPub and auth are raw bytes. */
export async function encryptBody(userPub, auth, payload) {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const uKey = await crypto.subtle.importKey('raw', userPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uKey }, pair.privateKey, 256));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const ikm = await hkdfBits(shared, auth, cat(utf8('WebPush: info\0'), userPub, asPub), 32);
  const cek = await hkdfBits(ikm, salt, utf8('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdfBits(ikm, salt, utf8('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, cat(payload, new Uint8Array([2]))));
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, cipher);
}

async function vapid(env) {
  await ready(env);
  const row = await env.DB.prepare("SELECT v FROM void_push_key WHERE k = 'vapid'").first();
  if (row && row.v) return JSON.parse(row.v);
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const pub = b64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  const stored = JSON.stringify({ jwk, pub });
  const r = await env.DB.prepare("INSERT OR IGNORE INTO void_push_key (k, v) VALUES ('vapid', ?)").bind(stored).run();
  if (!changed(r)) { const again = await env.DB.prepare("SELECT v FROM void_push_key WHERE k = 'vapid'").first(); return JSON.parse(again.v); }
  return { jwk, pub };
}

/** the public half of the signing key, for the browser's subscribe call. Never the private half. */
export async function pushPublicKey(env) {
  return (await vapid(env)).pub;
}

async function jwt(jwk, origin, now) {
  const h = b64url(utf8(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const p = b64url(utf8(JSON.stringify({ aud: origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: SITE })));
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = b64url(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(h + '.' + p))));
  return h + '.' + p + '.' + sig;
}

async function sendOne(keys, sub, payload, fetchFn, now) {
  let origin = '';
  try { origin = new URL(sub.endpoint).origin; } catch (_) { return 0; }
  const body = await encryptBody(b64urlToBytes(sub.p256dh), b64urlToBytes(sub.auth), utf8(JSON.stringify(payload)));
  const r = await fetchFn(sub.endpoint, { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'content-encoding': 'aes128gcm', ttl: '86400', urgency: 'high', authorization: 'vapid t=' + (await jwt(keys.jwk, origin, now)) + ',k=' + keys.pub }, body });
  return r.status;
}

async function sendAll(env, payload, fetchFn, now) {
  const keys = await vapid(env);
  const { results } = await env.DB.prepare('SELECT id, endpoint, p256dh, auth FROM void_push_sub').all();
  let sent = 0;
  for (const s of results || []) { // void-review: ok (one row per saved phone, a closed owner list)
    const code = await sendOne(keys, s, payload, fetchFn, now).catch(() => 0);
    if (code === 404 || code === 410) await env.DB.prepare('DELETE FROM void_push_sub WHERE id = ?').bind(s.id).run();
    else if (code >= 200 && code < 300) sent++;
  }
  return sent;
}

/** one test note to the phone that just subscribed. The public key in the signature is the same one the phone subscribed with. */
export async function pushTest(env, sub) {
  if (!subscriptionOk(sub)) return { ok: false, status: 400 };
  const keys = await vapid(env);
  const code = await sendOne(keys, { endpoint: sub.endpoint, p256dh: normKey(sub.keys.p256dh), auth: normKey(sub.keys.auth) }, { title: 'Verse', body: 'Verse notifications are on', url: '/updates/', tag: 'verse-on' }, fetch, Date.now()).catch(() => 0);
  return { ok: code >= 200 && code < 300, status: code };
}

async function ledger(env, origin) {
  if (!env || !env.ASSETS || typeof env.ASSETS.fetch !== 'function') return [];
  try {
    const r = await env.ASSETS.fetch(new Request(origin + '/void.growth.json'));
    if (!r || !r.ok) return [];
    const j = await r.json();
    return Array.isArray(j) ? j : [];
  } catch (_) { return []; }
}

/** write one note when the live build id is new, and push it. Quiet when the id is unchanged. */
export async function noticeNewBuild(env, opt = {}) {
  if (!env || !env.DB) return { fresh: false };
  await ready(env);
  const now = opt.now || Date.now();
  const origin = opt.origin || SITE;
  const sha = opt.sha || await currentBuild(env, origin);
  if (!sha) return { fresh: false };
  const prev = await env.DB.prepare("SELECT v FROM void_build_state WHERE k = 'sha'").first();
  if (prev && prev.v === sha) return { fresh: false, sha };
  const mark = await env.DB.prepare("SELECT v FROM void_build_state WHERE k = 'entryAt'").first();
  const all = opt.entries || await ledger(env, origin);
  const picked = entriesForBuild(all, mark && mark.v, now);
  const at = new Date(now).toISOString();
  const record = await readVersion(env, origin);
  const text = withVersion(noticeText(picked, at), record && record.version);
  const won = await env.DB.prepare('INSERT OR IGNORE INTO void_build_notice (id, sha, at, text) VALUES (?, ?, ?, ?)').bind(sha, sha, at, text).run();
  const newest = (Array.isArray(all) ? all : []).reduce((m, e) => (e && e.at > m ? e.at : m), (mark && mark.v) || '');
  await env.DB.prepare("INSERT INTO void_build_state (k, v) VALUES ('sha', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(sha).run();
  if (newest) await env.DB.prepare("INSERT INTO void_build_state (k, v) VALUES ('entryAt', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(newest).run();
  if (!changed(won)) return { fresh: false, sha };
  const payload = { title: record && record.label ? record.label + ' shipped' : 'Verse shipped', body: text.slice(0, 240), url: '/updates/', tag: 'verse-' + sha.slice(0, 12) };
  const sent = await sendAll(env, payload, opt.fetchFn || fetch, now).catch(() => 0);
  return { fresh: true, sha, text, sent };
}

/** one owner note that is not a build: the updates feed and a phone notification. Does not move the build watermark. */
export async function alertOwner(env, { title, body, url } = {}, opt = {}) {
  if (!env || !env.DB) return { ok: false };
  await ready(env);
  const now = opt.now || Date.now();
  const at = new Date(now).toISOString();
  const id = String(opt.id || ('alert-' + now.toString(36))).replace(/[^a-z0-9-]/gi, '').slice(0, 40);
  const text = String(body || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!id || !text) return { ok: false };
  const won = await env.DB.prepare('INSERT OR IGNORE INTO void_build_notice (id, sha, at, text) VALUES (?, ?, ?, ?)').bind(id, id, at, text).run();
  if (!changed(won)) return { ok: false, fresh: false };
  const payload = { title: String(title || 'Verse').slice(0, 80), body: text.slice(0, 240), url: url || '/shopper/', tag: id.slice(0, 32) };
  const sent = await sendAll(env, payload, opt.fetchFn || fetch, now).catch(() => 0);
  return { ok: true, fresh: true, sent };
}

export async function listNotices(env) {
  await ready(env);
  const { results } = await env.DB.prepare('SELECT id, sha, at, text FROM void_build_notice ORDER BY at DESC LIMIT 30').all();
  return results || [];
}

export async function dropSub(env, endpoint) {
  if (!/^https:\/\/\S{8,2000}$/.test(String(endpoint || ''))) return false;
  await ready(env);
  const id = (await sha256(endpoint)).slice(0, 32);
  await env.DB.prepare('DELETE FROM void_push_sub WHERE id = ?').bind(id).run();
  return true;
}

export async function saveSub(env, sub, now = Date.now()) {
  if (!subscriptionOk(sub)) return false;
  await ready(env);
  const id = (await sha256(sub.endpoint)).slice(0, 32);
  await env.DB.prepare('INSERT INTO void_push_sub (id, endpoint, p256dh, auth, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth, at = excluded.at').bind(id, sub.endpoint, normKey(sub.keys.p256dh), normKey(sub.keys.auth), new Date(now).toISOString()).run();
  return true;
}
