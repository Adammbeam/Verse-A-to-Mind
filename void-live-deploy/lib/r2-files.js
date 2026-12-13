// R2 file store helper (lib/r2-files.js): safe scoped file list, head, read, write, and delete over Verse's existing
// R2 binding (env.FILES || env.FILMS) under the isolated prefix "verse-files/<scope>/". Read-only by default.
// Tests: tools/r2-files.test.mjs.
const ROOT = 'verse-files/';
const SCOPE_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const KEY_RE = /^[A-Za-z0-9._/-]{1,180}$/;
const DEFAULT_MAX_READ = 262144;
const HARD_MAX_BYTES = 2097152;
const DEFAULT_LIMIT = 50;
const HARD_LIMIT = 100;
const SAFE_CT = /^(?:text\/(?:plain|markdown|csv|css|html|xml)|application\/(?:json|pdf|octet-stream|xml)|image\/(?:png|jpeg|webp|gif|svg\+xml))(?:\s*;.*)?$/i;
const TEXT_CT = /^(?:text\/|application\/(?:json|xml)|image\/svg\+xml)/i;

export function bucketOf(env) {
  if (!env || typeof env !== 'object') return null;
  return env.FILES || env.FILMS || null;
}

export function safeScope(scope) {
  const s = String(scope || '').trim().toLowerCase();
  if (!SCOPE_RE.test(s)) throw new Error('scope must be 1-32 lowercase letters, digits, _ or -');
  return s;
}

export function safeKey(scope, relKey) {
  const s = safeScope(scope);
  const k = String(relKey || '').trim().replace(/^\/+/, '');
  if (!k || !KEY_RE.test(k) || k.includes('..') || k.includes('//') || k.endsWith('/')) {
    throw new Error('invalid file key: use relative path characters without ".."');
  }
  return ROOT + s + '/' + k;
}

const stripRoot = (fullKey, scope) => String(fullKey || '').slice((ROOT + scope + '/').length);

export async function listFiles(env, scope, { prefix = '', limit = DEFAULT_LIMIT } = {}) {
  const bucket = bucketOf(env);
  if (!bucket) return { ok: false, error: 'No R2 bucket bound (FILES or FILMS).' };
  let s; try { s = safeScope(scope); } catch (e) { return { ok: false, error: e.message }; }
  const cleanPrefix = String(prefix || '').trim().replace(/^\/+/, '');
  if (cleanPrefix && (!KEY_RE.test(cleanPrefix) || cleanPrefix.includes('..'))) return { ok: false, error: 'invalid prefix' };
  const cap = Math.max(1, Math.min(HARD_LIMIT, Number(limit) || DEFAULT_LIMIT));
  const res = await bucket.list({ prefix: ROOT + s + '/' + cleanPrefix, limit: cap });
  const objects = (res && Array.isArray(res.objects)) ? res.objects : [];
  return {
    ok: true,
    scope: s,
    files: objects.map((o) => ({
      key: stripRoot(o.key, s),
      size: Number(o.size) || 0,
      etag: o.etag || '',
      uploaded: o.uploaded ? new Date(o.uploaded).toISOString() : null,
      contentType: (o.httpMetadata && o.httpMetadata.contentType) || 'application/octet-stream',
    })),
    truncated: !!(res && res.truncated),
  };
}

export async function headFile(env, scope, relKey) {
  const bucket = bucketOf(env);
  if (!bucket) return { ok: false, error: 'No R2 bucket bound (FILES or FILMS).' };
  let full, s;
  try { s = safeScope(scope); full = safeKey(s, relKey); } catch (e) { return { ok: false, error: e.message }; }
  const obj = await bucket.head(full);
  if (!obj) return { ok: false, error: 'File not found.' };
  return {
    ok: true,
    scope: s,
    key: stripRoot(full, s),
    size: Number(obj.size) || 0,
    etag: obj.etag || '',
    uploaded: obj.uploaded ? new Date(obj.uploaded).toISOString() : null,
    contentType: (obj.httpMetadata && obj.httpMetadata.contentType) || 'application/octet-stream',
  };
}

export async function readFile(env, scope, relKey, { maxBytes = DEFAULT_MAX_READ } = {}) {
  const bucket = bucketOf(env);
  if (!bucket) return { ok: false, error: 'No R2 bucket bound (FILES or FILMS).' };
  let full, s;
  try { s = safeScope(scope); full = safeKey(s, relKey); } catch (e) { return { ok: false, error: e.message }; }
  const cap = Math.max(1024, Math.min(HARD_MAX_BYTES, Number(maxBytes) || DEFAULT_MAX_READ));
  const obj = await bucket.get(full);
  if (!obj) return { ok: false, error: 'File not found.' };
  if (Number(obj.size) > cap) return { ok: false, error: 'File exceeds read cap (' + cap + ' bytes).' };
  const ct = (obj.httpMetadata && obj.httpMetadata.contentType) || 'application/octet-stream';
  if (TEXT_CT.test(ct)) {
    const text = await obj.text();
    return { ok: true, scope: s, key: stripRoot(full, s), contentType: ct, encoding: 'utf8', size: Number(obj.size) || text.length, content: text };
  }
  const buf = new Uint8Array(await obj.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return { ok: true, scope: s, key: stripRoot(full, s), contentType: ct, encoding: 'base64', size: buf.length, content: btoa(bin) };
}

export async function writeFile(env, scope, relKey, content, { contentType = 'text/plain; charset=utf-8', allowWrite = false, maxBytes = HARD_MAX_BYTES } = {}) {
  if (!allowWrite) return { ok: false, error: 'Read-only mode: pass allowWrite: true to write files.' };
  const bucket = bucketOf(env);
  if (!bucket) return { ok: false, error: 'No R2 bucket bound (FILES or FILMS).' };
  if (!SAFE_CT.test(String(contentType || ''))) return { ok: false, error: 'Unsupported content type.' };
  let full, s;
  try { s = safeScope(scope); full = safeKey(s, relKey); } catch (e) { return { ok: false, error: e.message }; }
  const cap = Math.max(1024, Math.min(HARD_MAX_BYTES, Number(maxBytes) || HARD_MAX_BYTES));
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content instanceof Uint8Array ? content : null;
  if (!bytes) return { ok: false, error: 'content must be a string or Uint8Array.' };
  if (bytes.byteLength > cap) return { ok: false, error: 'File exceeds write cap (' + cap + ' bytes).' };
  const putRes = await bucket.put(full, bytes, { httpMetadata: { contentType } });
  return { ok: true, scope: s, key: stripRoot(full, s), size: bytes.byteLength, contentType, etag: (putRes && putRes.etag) || '' };
}

export async function deleteFile(env, scope, relKey, { allowWrite = false } = {}) {
  if (!allowWrite) return { ok: false, error: 'Read-only mode: pass allowWrite: true to delete files.' };
  const bucket = bucketOf(env);
  if (!bucket) return { ok: false, error: 'No R2 bucket bound (FILES or FILMS).' };
  let full, s;
  try { s = safeScope(scope); full = safeKey(s, relKey); } catch (e) { return { ok: false, error: e.message }; }
  await bucket.delete(full);
  return { ok: true, scope: s, key: stripRoot(full, s), deleted: true };
}
