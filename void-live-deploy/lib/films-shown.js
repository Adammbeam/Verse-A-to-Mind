// Which films the Videos page shows. Pure: it reads a list and says what stays.
// A visitor sees only finished, playable films: no title twice (the newest one stays), nothing the server marks unlisted or without a
// link to play, and nothing that has been up for days and was never watched. A film younger than that has had no chance to be watched
// yet, so it shows. When nothing is left the page shows no film section at all, and no words about it (owner, 2026-12-03).
export const QUIET_MS = 3 * 24 * 3600e3;
const norm = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();

/** a filter for the pages of one visit, newest first: `keep(films, views, now)` -> the films to show; a title seen on an earlier page is a repeat too. */
export function filmFilter() {
  const seen = new Set();
  return (films, views = {}, now = Date.now()) => {
    const out = [];
    for (const f of Array.isArray(films) ? films : []) {
      if (!f || !f.id || !f.src || f.unlisted) continue;
      const key = norm(f.title) || f.id;
      if (seen.has(key)) continue;
      const age = now - new Date(f.at).getTime();
      if (!((views || {})[f.id] > 0) && age > QUIET_MS) continue;
      seen.add(key); out.push(f);
    }
    return out;
  };
}
