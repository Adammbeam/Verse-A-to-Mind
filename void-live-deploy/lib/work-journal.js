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
  return {
    builder: cut(b.builder, 60) || cut(who, 60) || 'unknown', title, status,
    summary: String(b.summary ?? '').trim().slice(0, 2000), links: links.join(' '), area: cut(b.area, 120),
    blocked_on: status === 'blocked' ? cut(b.blocked_on || b.blockedOn, 120) : '',
    logged_by: cut(who, 60) || cut(b.logged_by, 60), files: files.join(' '),
    before: cut(b.before, 80), after: cut(b.after, 80),
  };
}
export const isStale = (e, now = Date.now()) => !!e && e.status === 'working' && now - (e.updated_at || e.created_at || 0) >= STALE_MS;
// a stored row, whatever its column vintage, in one shape
export function shapeEntry(r = {}) {
  return {
    id: r.id, builder: r.builder || '', title: r.title || '', status: STATUSES.includes(r.status) ? r.status : 'open',
    summary: r.summary || '', links: String(r.links || '').split(/\s+/).filter(Boolean), area: r.area || '',
    blocked_on: r.blocked_on || '', logged_by: r.logged_by || '', files: String(r.files || '').split(/\s+/).filter(Boolean),
    before: r.before || '', after: r.after || '',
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
