// Verse's version number, as the deploy wrote it to /version.json (tools/verse-version.mjs).
// Verse 1.<n>, n = change requests landed on main. Read by /api/version, /api/whats-new, /whats-new/ and the build notes.

export async function readVersion(env, origin = 'https://a-to-mind.com') {
  if (!env || !env.ASSETS || typeof env.ASSETS.fetch !== 'function') return null;
  try {
    const r = await env.ASSETS.fetch(new Request(new URL('/version.json', origin)));
    if (!r || !r.ok) return null;
    const j = await r.json();
    return j && typeof j.version === 'string' && /^\d+\.\d+$/.test(j.version) ? j : null;
  } catch (_) { return null; }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 'Dec 14' in New York time. Pure. */
export function dayLabel(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'numeric', day: 'numeric' }).formatToParts(new Date(t));
  const m = Number((parts.find((p) => p.type === 'month') || {}).value), d = (parts.find((p) => p.type === 'day') || {}).value;
  return MONTHS[m - 1] + ' ' + d;
}
function dayKey(iso) {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)) : '';
}

/** the version a changelog entry shipped in: the first landing at or after the entry was written; the newest when none is later. Pure. */
export function versionForEntry(history, entryAt, current) {
  const t = Date.parse(entryAt);
  const h = Array.isArray(history) ? history : [];
  if (Number.isFinite(t)) for (const [n, at] of h) { const lt = Date.parse(at); if (Number.isFinite(lt) && lt >= t - 60000) return n; }
  return current;
}

/** changelog entries of the window, newest first, one group per day (New York time). A day's heading names the newest
 *  version that day reached: the last landing on that day, and for the newest day the current version. Pure. */
export function groupByVersion(entries, record, { since = 0, limit = 30, plain = (s) => s } = {}) {
  const current = record ? Number(record.landed) || Number(String(record.version).split('.')[1]) || 0 : 0;
  const history = record && Array.isArray(record.history) ? record.history : [];
  const rows = (Array.isArray(entries) ? entries : [])
    .filter((e) => e && Number.isFinite(Date.parse(e.at)) && Date.parse(e.at) >= since)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .map((e) => ({ line: plain(e.what), at: e.at }))
    .filter((r) => r.line)
    .slice(0, limit);
  const groups = [];
  for (const r of rows) {
    const key = dayKey(r.at);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) { g = { key, day: dayLabel(r.at), n: 0, lines: [] }; groups.push(g); }
    g.lines.push(r.line);
  }
  return groups.map((g, i) => {
    let n = 0;
    for (const [k, at] of history) if (dayKey(at) <= g.key && k > n) n = k; // the newest version reached by the end of that day
    if (i === 0 || !n) n = Math.max(n, i === 0 ? current : 0);
    if (!n) n = current;
    const v = '1.' + n;
    return { version: v, day: g.day, heading: 'Verse ' + v + ' · ' + g.day, lines: g.lines };
  });
}
