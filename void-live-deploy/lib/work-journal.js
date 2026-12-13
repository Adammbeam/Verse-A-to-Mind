// The builder work journal (/journal/work/, /api/journal): who is building what, what shipped, what is blocked and on
// whom. Pure pieces only; storage and auth live in functions/api/journal/[[path]].js. The void_journal table already
// exists in D1 (blank start, no backfill, never dropped); new columns arrive by guarded ALTER TABLE there.
// (/journal/ itself is the Earth science journal, live long before this; the builders' journal sits under it.)
export const STATUSES = ['open', 'working', 'blocked', 'shipped'];
export const STALE_MS = 6 * 3600e3; // a working entry quiet this long reopens as up for grabs
export const MAX_FILE = 8 * 1024 * 1024;
export const FILE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'text/plain': 'txt', 'application/pdf': 'pdf' };
const cut = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
// one entry from whatever a builder sent, cleaned and bounded; null when it has no title
export function cleanEntry(b = {}, who = '') {
  const title = cut(b.title, 160); if (!title) return null;
  const status = STATUSES.includes(b.status) ? b.status : 'working';
  const links = (Array.isArray(b.links) ? b.links : String(b.links || '').split(/[\s,]+/)).map((x) => cut(x, 300)).filter((x) => /^https?:\/\//.test(x) || x.startsWith('/')).slice(0, 8);
  const files = (Array.isArray(b.files) ? b.files : []).map((x) => cut(x, 80)).filter((x) => /^[a-z0-9-]+\.[a-z0-9]+$/i.test(x)).slice(0, 8);
  const img = cut(b.image_url ?? b.imageUrl, 300);
  return {
    builder: cut(b.builder, 60) || cut(b.author, 60) || cut(who, 60) || 'unknown', title, status,
    summary: String(b.summary ?? '').trim().slice(0, 2000), links: links.join(' '), area: cut(b.area, 120),
    blocked_on: status === 'blocked' ? cut(b.blocked_on || b.blockedOn, 120) : '',
    logged_by: cut(who, 60) || cut(b.logged_by, 60), files: files.join(' '),
    before: cut(b.before, 80), after: cut(b.after, 80),
    image_url: /^(https?:\/\/|\/)/.test(img) ? img : '',
  };
}
// a stored time: epoch ms (number or digits) or an ISO date string (the rows written straight into D1); 0 when unknown
export const timeMs = (v) => { if (v == null || v === '') return 0; if (typeof v === 'number') return v; const s = String(v).trim(); if (/^\d+$/.test(s)) return +s; const t = Date.parse(s); return Number.isFinite(t) ? t : 0; };
export const isStale = (e, now = Date.now()) => !!e && e.status === 'working' && now - (timeMs(e.updated_at) || timeMs(e.created_at) || 0) >= STALE_MS;
// links are stored space separated by this API, or as a JSON array by rows written straight into D1
const linkList = (v) => { const s = String(v || '').trim(); if (s.startsWith('[')) { try { const a = JSON.parse(s); if (Array.isArray(a)) return a.map(String).filter(Boolean); } catch (_) {} } return s.split(/\s+/).filter(Boolean); };
// a stored row, whatever its column vintage, in one shape
export function shapeEntry(r = {}) {
  return {
    id: r.id, builder: r.builder || r.author || '', title: r.title || '', status: STATUSES.includes(r.status) ? r.status : 'open',
    summary: r.summary || '', links: linkList(r.links), area: r.area || '',
    blocked_on: r.blocked_on || '', logged_by: r.logged_by || '', files: String(r.files || '').split(/\s+/).filter(Boolean),
    before: r.before || '', after: r.after || '', image_url: r.image_url || '',
    created_at: r.created_at || r.at || 0, updated_at: r.updated_at || r.created_at || r.at || 0,
  };
}
export const cleanFocus = (v) => (Array.isArray(v) ? v : String(v || '').split('\n')).map((x) => cut(x, 160)).filter(Boolean).slice(0, 3);
// the plain-text journal a builder reads before picking up work: focus first, then blocked, open, working, shipped
export function journalText(focus, entries) {
  const out = ['VERSE JOURNAL'];
  if (focus.length) { out.push('', 'FOCUS'); for (const f of focus) out.push('- ' + f); }
  for (const st of ['blocked', 'open', 'working', 'shipped']) {
    const rows = entries.filter((e) => e.status === st); if (!rows.length) continue;
    out.push('', st.toUpperCase());
    for (const e of rows) {
      out.push(`- [${e.id}] ${e.builder}: ${e.title}` + (e.area ? ` (${e.area})` : '') + (e.blocked_on ? ` — blocked on ${e.blocked_on}` : ''));
      if (e.summary) out.push('  ' + e.summary.replace(/\n/g, '\n  '));
      if (e.links.length) out.push('  ' + e.links.join(' '));
    }
  }
  return out.join('\n') + '\n';
}
