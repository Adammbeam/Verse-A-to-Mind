// Tests for lib/r2-files.js (scoped R2 list, head, read, write, delete, path traversal & read-only guards).
// Run: node --test tools/r2-files.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeKey, listFiles, headFile, readFile, writeFile, deleteFile } from '../void-live-deploy/lib/r2-files.js';

function memoryBucket() {
  const map = new Map();
  return {
    async put(key, value, opts = {}) {
      const bytes = value instanceof Uint8Array ? value : new TextEncoder().encode(String(value));
      const entry = { key, bytes, size: bytes.byteLength, etag: 'e-' + bytes.byteLength, uploaded: new Date('2026-12-06T00:00:00Z'), httpMetadata: opts.httpMetadata || {} };
      map.set(key, entry);
      return entry;
    },
    async head(key) { return map.get(key) || null; },
    async get(key) {
      const e = map.get(key);
      if (!e) return null;
      return { ...e, text: async () => new TextDecoder().decode(e.bytes), arrayBuffer: async () => e.bytes.buffer.slice(e.bytes.byteOffset, e.bytes.byteOffset + e.bytes.byteLength) };
    },
    async list({ prefix = '', limit = 100 } = {}) {
      const objects = [...map.values()].filter((e) => e.key.startsWith(prefix)).slice(0, limit);
      return { objects, truncated: false };
    },
    async delete(key) { map.delete(key); },
  };
}

test('safeKey isolates scopes under verse-files/ and blocks traversal', () => {
  assert.equal(safeKey('notes', '2026/hello.md'), 'verse-files/notes/2026/hello.md');
  assert.throws(() => safeKey('notes', '../verse-code/pack.idx'));
  assert.throws(() => safeKey('../bad', 'a.txt'));
  assert.throws(() => safeKey('notes', 'dir/'));
});

test('r2-files enforces read-only by default and supports write, head, list, read, and delete when enabled', async () => {
  const env = { FILMS: memoryBucket() };
  const blocked = await writeFile(env, 'proj1', 'readme.txt', 'hello');
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /Read-only mode/);

  const w = await writeFile(env, 'proj1', 'readme.txt', 'hello verse', { allowWrite: true });
  assert.equal(w.ok, true);
  assert.equal(w.size, 11);

  const h = await headFile(env, 'proj1', 'readme.txt');
  assert.equal(h.ok, true);
  assert.equal(h.key, 'readme.txt');

  const l = await listFiles(env, 'proj1');
  assert.equal(l.ok, true);
  assert.deepEqual(l.files.map((f) => f.key), ['readme.txt']);

  const r = await readFile(env, 'proj1', 'readme.txt');
  assert.equal(r.ok, true);
  assert.equal(r.encoding, 'utf8');
  assert.equal(r.content, 'hello verse');

  const bin = await writeFile(env, 'proj1', 'icon.png', new Uint8Array([1, 2, 3, 4]), { contentType: 'image/png', allowWrite: true });
  assert.equal(bin.ok, true);
  const rb = await readFile(env, 'proj1', 'icon.png');
  assert.equal(rb.encoding, 'base64');
  assert.equal(rb.content, 'AQIDBA==');

  const delBlocked = await deleteFile(env, 'proj1', 'readme.txt');
  assert.equal(delBlocked.ok, false);
  const del = await deleteFile(env, 'proj1', 'readme.txt', { allowWrite: true });
  assert.equal(del.ok, true);
  assert.equal((await headFile(env, 'proj1', 'readme.txt')).ok, false);
});
