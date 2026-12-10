// D1-backed Collections/CMS + block-based static site builder + free RDAP domain availability check.
// No brand names, no paid keys, strict HTML escaping. Tests: tools/collections-site.test.mjs.
const NAME_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i;
const MAX_JSON_BYTES = 32768;

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = (u) => (/^https?:\/\/|^\/|^#/i.test(String(u || '').trim()) ? String(u).trim() : '#');

export async function ensureCollectionsTable(db) {
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS void_collections (collection TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (collection, id))',
  ).run();
}

export async function putItem(db, collection, id, data, now = Date.now()) {
  const c = String(collection || '').trim().toLowerCase(), k = String(id || '').trim().toLowerCase();
  if (!NAME_RE.test(c) || !NAME_RE.test(k)) return { ok: false, error: 'collection and id must be 1-48 lowercase letters, digits, _ or -.' };
  const payload = JSON.stringify(data == null ? {} : data);
  if (payload.length > MAX_JSON_BYTES) return { ok: false, error: 'Item exceeds 32 KB limit.' };
  await ensureCollectionsTable(db);
  await db.prepare('INSERT OR REPLACE INTO void_collections (collection, id, data, updated) VALUES (?, ?, ?, ?)').bind(c, k, payload, now).run();
  return { ok: true, collection: c, id: k, updated: now };
}

export async function getItem(db, collection, id) {
  const c = String(collection || '').trim().toLowerCase(), k = String(id || '').trim().toLowerCase();
  if (!NAME_RE.test(c) || !NAME_RE.test(k)) return { ok: false, error: 'Invalid collection or id.' };
  await ensureCollectionsTable(db);
  const row = await db.prepare('SELECT id, data, updated FROM void_collections WHERE collection = ? AND id = ?').bind(c, k).first();
  if (!row) return { ok: false, error: 'Not found.' };
  return { ok: true, collection: c, id: row.id, data: JSON.parse(row.data), updated: row.updated };
}

export async function listItems(db, collection, { limit = 50 } = {}) {
  const c = String(collection || '').trim().toLowerCase();
  if (!NAME_RE.test(c)) return { ok: false, error: 'Invalid collection.' };
  const cap = Math.max(1, Math.min(200, Number(limit) || 50));
  await ensureCollectionsTable(db);
  const res = await db.prepare('SELECT id, data, updated FROM void_collections WHERE collection = ? ORDER BY updated DESC LIMIT ?').bind(c, cap).all();
  const rows = (res && Array.isArray(res.results)) ? res.results : [];
  return { ok: true, collection: c, items: rows.map((r) => ({ id: r.id, data: JSON.parse(r.data), updated: r.updated })) };
}

export async function deleteItem(db, collection, id) {
  const c = String(collection || '').trim().toLowerCase(), k = String(id || '').trim().toLowerCase();
  if (!NAME_RE.test(c) || !NAME_RE.test(k)) return { ok: false, error: 'Invalid collection or id.' };
  await ensureCollectionsTable(db);
  await db.prepare('DELETE FROM void_collections WHERE collection = ? AND id = ?').bind(c, k).run();
  return { ok: true, collection: c, id: k, deleted: true };
}

export function renderSiteHtml({ title = 'My Site', accent = '#6d4aff', blocks = [] } = {}) {
  const color = /^#[0-9a-f]{3,6}$/i.test(String(accent)) ? String(accent) : '#6d4aff';
  const sections = (Array.isArray(blocks) ? blocks.slice(0, 24) : []).map((b) => {
    if (!b || typeof b !== 'object') return '';
    if (b.type === 'hero') {
      return '<section class="hero"><h1>' + esc(b.heading || title) + '</h1><p>' + esc(b.sub || '') + '</p>'
        + (b.ctaText ? '<a class="btn" href="' + esc(safeUrl(b.ctaHref)) + '">' + esc(b.ctaText) + '</a>' : '') + '</section>';
    }
    if (b.type === 'features') {
      const items = (Array.isArray(b.items) ? b.items.slice(0, 12) : []).map((it) => '<div class="card"><h3>' + esc(it.title) + '</h3><p>' + esc(it.body) + '</p></div>').join('');
      return '<section><h2>' + esc(b.heading || 'Features') + '</h2><div class="grid">' + items + '</div></section>';
    }
    if (b.type === 'faq') {
      const items = (Array.isArray(b.items) ? b.items.slice(0, 12) : []).map((it) => '<details><summary>' + esc(it.q) + '</summary><p>' + esc(it.a) + '</p></details>').join('');
      return '<section><h2>' + esc(b.heading || 'Questions') + '</h2>' + items + '</section>';
    }
    if (b.type === 'cta') {
      return '<section class="cta"><h2>' + esc(b.heading || 'Ready?') + '</h2><p>' + esc(b.body || '') + '</p><a class="btn" href="' + esc(safeUrl(b.href)) + '">' + esc(b.button || 'Get started') + '</a></section>';
    }
    return '<section><p>' + esc(b.text || '') + '</p></section>';
  }).join('\n');

  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title>'
    + '<style>body{margin:0;font-family:system-ui,sans-serif;background:#0e0e11;color:#f2f2f5;line-height:1.55}main{max-width:900px;margin:0 auto;padding:40px 20px}section{margin:40px 0}.hero h1{font-size:2.4rem;margin:0 0 12px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}.card{background:#18181f;border:1px solid #2b2b36;border-radius:10px;padding:18px}.btn{display:inline-block;margin-top:14px;padding:10px 18px;border-radius:8px;background:' + color + ';color:#fff;text-decoration:none;font-weight:600}details{background:#18181f;border:1px solid #2b2b36;border-radius:8px;padding:12px 16px;margin:10px 0}</style></head><body><main>'
    + sections + '</main></body></html>';
}

export async function checkDomain(domain, fetchFn = fetch) {
  const d = String(domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
  if (!DOMAIN_RE.test(d)) return { ok: false, error: 'Give a valid domain name like example.org.' };
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetchFn('https://rdap.org/domain/' + encodeURIComponent(d), { signal: ctl.signal, headers: { accept: 'application/rdap+json', 'user-agent': 'Verse/1 (https://a-to-mind.com; domain lookup)' } });
    clearTimeout(timer);
    if (r.status === 404) return { ok: true, domain: d, available: true, source: 'RDAP' };
    if (r.ok) return { ok: true, domain: d, available: false, source: 'RDAP' };
    return { ok: false, domain: d, error: 'RDAP answered ' + r.status };
  } catch (_) {
    clearTimeout(timer);
    return { ok: false, domain: d, error: 'RDAP lookup timed out or failed.' };
  }
}
