// /api/journal: the builder work journal (lib/work-journal.js, page /journal/work/).
//   GET  /api/journal[?format=text]   focus pins + entries (public read; a working entry quiet 6+ hours reopens here)
//   POST /api/journal {builder,title,status,summary,links,area,blocked_on,files,before,after}   team key or owner
//   POST /api/journal {do:'focus', focus:[...]}   owner only, 1-3 pins
//   POST /api/journal {do:'update', id, status, summary?...}   team key or owner; touching an entry resets its clock
//   POST /api/journal/upload (multipart file, or raw body + ?name=)   team key or owner; pics/files for entries
//   GET  /api/journal/file/:id   a shared upload, served from R2 (FILMS bucket, journal/ prefix)
// WHAT A STRANGER COULD MAKE THIS DO: read the journal (names, titles, summaries builders chose to log) and fetch a
// shared file by its unguessable id. Every write needs a team key or the owner; uploads are type- and size-capped.
// The void_journal table already exists in D1: it is never dropped and never backfilled; new columns are added by
// guarded ALTER TABLE, and inserts name only columns the table actually has.
import { cleanEntry, cleanFocus, isStale, shapeEntry, journalText, MAX_FILE, FILE_TYPES } from '../../../lib/work-journal.js';
import { whoIs } from '../team.js';
const J = (b, s = 200) => Response.json(b, { status: s, headers: { 'cache-control': 'no-store' } });
const COLS = { builder: "TEXT NOT NULL DEFAULT ''", title: "TEXT NOT NULL DEFAULT ''", status: "TEXT NOT NULL DEFAULT 'open'", summary: "TEXT NOT NULL DEFAULT ''", links: "TEXT NOT NULL DEFAULT ''", area: "TEXT NOT NULL DEFAULT ''", blocked_on: "TEXT NOT NULL DEFAULT ''", logged_by: "TEXT NOT NULL DEFAULT ''", files: "TEXT NOT NULL DEFAULT ''", before: "TEXT NOT NULL DEFAULT ''", after: "TEXT NOT NULL DEFAULT ''", image_url: "TEXT NOT NULL DEFAULT ''", created_at: 'INTEGER NOT NULL DEFAULT 0', updated_at: 'INTEGER NOT NULL DEFAULT 0' };
// The live table predates this API: id is TEXT with no default and author is NOT NULL with no default, and its times are ISO
// text. So every write reads the real columns (PRAGMA) and fills id, author and the time format to match what the table has.
const WRITE_COLS = ['id', 'author', 'builder', 'title', 'status', 'summary', 'links', 'area', 'blocked_on', 'logged_by', 'files', 'before', 'after', 'image_url', 'created_at', 'updated_at'];
async function colsOf(D) { const { results } = await D.prepare('PRAGMA table_info(void_journal)').all(); return new Map(results.map((c) => [c.name, c])); }
const newId = (now) => 'journal-' + now + '-' + [...crypto.getRandomValues(new Uint8Array(3))].map((b) => b.toString(16).padStart(2, '0')).join('');
const timeFor = (col, now) => (/INT/i.test(col?.type || '') ? now : new Date(now).toISOString());
const ready = new WeakSet(); // per database binding, so a fresh database still gets its tables
async function db(env) {
  if (!env.DB) return null;
  if (!ready.has(env.DB)) {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS void_journal (id INTEGER PRIMARY KEY AUTOINCREMENT, builder TEXT, title TEXT, status TEXT, summary TEXT, links TEXT, logged_by TEXT, created_at INTEGER, updated_at INTEGER)').run();
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS void_journal_focus (id INTEGER PRIMARY KEY, items TEXT NOT NULL DEFAULT \'\', at INTEGER NOT NULL DEFAULT 0)').run();
    const { results } = await env.DB.prepare('PRAGMA table_info(void_journal)').all();
    const have = new Set(results.map((r) => r.name));
    for (const [c, t] of Object.entries(COLS)) if (!have.has(c)) await env.DB.prepare(`ALTER TABLE void_journal ADD COLUMN ${c} ${t}`).run().catch(() => null); // void-review: ok (fixed column list, once per isolate)
    ready.add(env.DB);
  }
  return env.DB;
}
async function focusOf(D) { const r = await D.prepare('SELECT items FROM void_journal_focus WHERE id = 1').first().catch(() => null); try { return cleanFocus(JSON.parse(r?.items || '[]')); } catch (_) { return []; } }
// the 6-hour auto-handoff, lazily on read: reopen once (the status flip is the guard), notes/files intact, ping #work
async function reopenStale(D, now) {
  const { results } = await D.prepare("SELECT * FROM void_journal WHERE status = 'working'").all();
  for (const r of results.map(shapeEntry).filter((e) => isStale(e, now))) {
    const took = await D.prepare("UPDATE void_journal SET status = 'open', updated_at = ? WHERE id = ? AND status = 'working'").bind(now, r.id).run(); // void-review: ok - bounded to working rows stale 6h+; the status flip guards it so each row reopens once
    if (took.meta.changes === 1) await D.prepare('INSERT INTO void_team_msgs (channel, thread, at, by, body, job, mentions) VALUES (?, 0, ?, ?, ?, NULL, ?)').bind('work', now, 'verse', `Journal: "${r.title}" (${r.builder}) went quiet for 6+ hours and is up for grabs — /journal/work/`, '').run().catch(() => null); // void-review: ok - one ping per row, only when the reopen above took it
  }
}
async function entriesOf(D) { const { results } = await D.prepare('SELECT * FROM void_journal ORDER BY updated_at DESC, id DESC LIMIT 200').all(); return results.map(shapeEntry); }
export async function onRequest({ request, env, params }) {
  const D = await db(env); if (!D) return J({ ok: false, say: 'storage not bound' }, 503);
  const path = (params.path || []).join('/'), url = new URL(request.url), now = Date.now();
  if (request.method === 'GET' && path.startsWith('file/')) {
    const id = path.slice(5); if (!/^[a-z0-9-]+\.[a-z0-9]+$/i.test(id) || !env.FILMS) return J({ ok: false }, 404);
    const obj = await env.FILMS.get('journal/' + id); if (!obj) return J({ ok: false }, 404);
    return new Response(obj.body, { headers: { 'content-type': obj.httpMetadata?.contentType || 'application/octet-stream', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' } });
  }
  if (request.method === 'GET') {
    await reopenStale(D, now);
    const [focus, entries] = [await focusOf(D), await entriesOf(D)];
    if (url.searchParams.get('format') === 'text') return new Response(journalText(focus, entries), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
    return J({ ok: true, focus, entries });
  }
  if (request.method !== 'POST') return J({ ok: false }, 405);
  const me = await whoIs(request, env).catch(() => null);
  if (!me || (me.kind !== 'owner' && me.kind !== 'agent')) return J({ ok: false, say: 'team key or owner only' }, 401);
  const who = me.kind === 'owner' ? 'owner' : me.agent.name;
  if (path === 'upload') {
    if (!env.FILMS) return J({ ok: false, say: 'files not bound' }, 503);
    let bytes, type;
    if ((request.headers.get('content-type') || '').includes('multipart/form-data')) { const f = (await request.formData()).get('file'); if (!f || typeof f === 'string') return J({ ok: false, say: 'no file' }, 400); bytes = await f.arrayBuffer(); type = f.type; }
    else { bytes = await request.arrayBuffer(); type = (request.headers.get('content-type') || '').split(';')[0].trim(); }
    if (!FILE_TYPES[type]) return J({ ok: false, say: 'pics, text and pdf only' }, 415);
    if (!bytes.byteLength || bytes.byteLength > MAX_FILE) return J({ ok: false, say: 'file is empty or over 8 MB' }, 413);
    const id = [...crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(16).padStart(2, '0')).join('') + '.' + FILE_TYPES[type];
    await env.FILMS.put('journal/' + id, bytes, { httpMetadata: { contentType: type } });
    return J({ ok: true, id, url: '/api/journal/file/' + id }, 201);
  }
  const b = await request.json().catch(() => null); if (!b) return J({ ok: false, say: 'json body' }, 400);
  if (b.do === 'focus') {
    if (me.kind !== 'owner') return J({ ok: false, say: 'the owner pins the focus' }, 403);
    const focus = cleanFocus(b.focus);
    await D.prepare('INSERT INTO void_journal_focus (id, items, at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET items = excluded.items, at = excluded.at').bind(JSON.stringify(focus), now).run();
    return J({ ok: true, focus });
  }
  if (b.do === 'update') {
    const cur = b.id == null || b.id === '' ? null : await D.prepare('SELECT * FROM void_journal WHERE id = ?').bind(typeof b.id === 'number' ? b.id : String(b.id)).first();
    if (!cur) return J({ ok: false, say: 'no such entry' }, 404);
    const e = cleanEntry({ ...shapeEntry(cur), ...b, links: b.links ?? shapeEntry(cur).links, files: b.files ?? shapeEntry(cur).files, image_url: b.image_url ?? b.imageUrl ?? cur.image_url }, who);
    if (!e) return J({ ok: false, say: 'title needed' }, 400);
    const cols = await colsOf(D);
    const vals = { builder: e.builder, author: e.builder, title: e.title, status: e.status, summary: e.summary, links: e.links, area: e.area, blocked_on: e.blocked_on, files: e.files, before: e.before, after: e.after, image_url: e.image_url, updated_at: timeFor(cols.get('updated_at'), now) };
    const set = WRITE_COLS.filter((c) => c in vals && cols.has(c));
    await D.prepare(`UPDATE void_journal SET ${set.map((c) => c + ' = ?').join(', ')} WHERE id = ?`).bind(...set.map((c) => vals[c]), cur.id).run(); // void-review: ok - column names come from the fixed WRITE_COLS list, values are bound
    return J({ ok: true, id: cur.id });
  }
  const e = cleanEntry(b, who); if (!e) return J({ ok: false, say: 'title needed' }, 400);
  const cols = await colsOf(D), idCol = cols.get('id');
  const autoId = !!idCol && idCol.pk === 1 && /INT/i.test(idCol.type || '');
  const id = autoId ? null : newId(now);
  const vals = { id, author: e.builder, builder: e.builder, title: e.title, status: e.status, summary: e.summary, links: e.links, area: e.area, blocked_on: e.blocked_on, logged_by: e.logged_by, files: e.files, before: e.before, after: e.after, image_url: e.image_url, created_at: timeFor(cols.get('created_at'), now), updated_at: timeFor(cols.get('updated_at'), now) };
  const names = WRITE_COLS.filter((c) => cols.has(c) && !(c === 'id' && autoId));
  const r = await D.prepare(`INSERT INTO void_journal (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')}) RETURNING id`).bind(...names.map((c) => vals[c])).first(); // void-review: ok - column names come from the fixed WRITE_COLS list, values are bound
  return J({ ok: true, id: r?.id ?? id }, 201);
}
