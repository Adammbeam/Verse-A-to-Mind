// A weekly recap from the changelog Verse already keeps. Rule-based: no model, no key, no post.
const clip = (t, n) => { if (t.length <= n) return t; const cut = t.slice(0, n).replace(/\s+\S*$/, '').trimEnd(); return cut || t.slice(0, n); };

/** one changelog line as a short sentence. Pure. */
export function plain(what) {
  let t = String(what || '').replace(/\s+/g, ' ').trim();
  t = (t.split(/[;.]/)[0] || '').replace(/\b[0-9a-f]{7,40}\b/gi, '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** a ready-to-post summary, 280 characters at most. Pure. */
export function summaryOf(lines) {
  const lead = "What's new on Verse: ";
  const body = (Array.isArray(lines) ? lines : []).filter(Boolean);
  if (!body.length) return lead + 'a quiet week.';
  return clip(lead + body.slice(0, 4).join('; '), 280);
}

/** how many landed lines the page shows. A busy week (the Dec 9 ship) is more than twelve. */
export const MAX_LINES = 30;

/** landed lines in the last `days` before `now`. Newest first, MAX_LINES at most. Pure. */
export function recap(entries, { now = Date.now(), days = 7 } = {}) {
  const raw = Number(days);
  const n = Math.max(1, Math.min(90, Number.isFinite(raw) ? Math.round(raw) : 7));
  const since = now - n * 864e5;
  const lines = (Array.isArray(entries) ? entries : [])
    .filter((e) => e && Number.isFinite(Date.parse(e.at)) && Date.parse(e.at) >= since)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .map((e) => plain(e.what))
    .filter(Boolean)
    .slice(0, MAX_LINES);
  return { days: n, since: new Date(since).toISOString(), lines, summary: summaryOf(lines) };
}
