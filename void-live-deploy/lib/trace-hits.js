// What the API's own answers looked like, for Verse's nightly trace review (lib/trace-review.js; Adam, 2026-12-02, from the Vercel CEO talk:
// "every night Verse reviews its own day and writes what could have gone better"). Until this file, nothing in D1 said how many /api answers
// were a 5xx or how many were slow, so the review could not see either. lib/guard.js calls noteHit after each /api answer; only a 5xx or an
// answer slower than SLOW_MS is written, so an ordinary request costs nothing.
//
// One row per UTC hour, route and kind, counted up (the same shape as lib/shortfall.js). The route is the path's second segment only
// (/api/<route>/...), checked against ROUTE_RE, so no id, query, ask or key from a request is ever kept. No imports: guard.js loads this.
export const SLOW_MS = 8000;
export const KEEP_DAYS = 14;
export const ROUTE_RE = /^[a-z0-9][a-z0-9_-]{0,40}$/i;
export const TABLE = 'CREATE TABLE IF NOT EXISTS void_trace_hits (hour TEXT NOT NULL, route TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, max_ms INTEGER NOT NULL, PRIMARY KEY (hour, route, kind))';
const BUMP = 'INSERT INTO void_trace_hits (hour, route, kind, n, max_ms) VALUES (?, ?, ?, 1, ?) ON CONFLICT(hour, route, kind) DO UPDATE SET n = n + 1, max_ms = MAX(max_ms, excluded.max_ms)';

/** '2026-12-02T21' for a time in ms. Pure. */
export const hourOf = (ms) => new Date(ms).toISOString().slice(0, 13);

/** which kinds an answer counts as: [] for an ordinary one, else '5xx' and/or 'slow'. Pure. */
export function kindsOf(status, ms) {
  const k = [];
  if (Number(status) >= 500 && Number(status) <= 599) k.push('5xx');
  if (Number.isFinite(ms) && ms >= SLOW_MS) k.push('slow');
  return k;
}

/** the route a path is counted under, or '' when it is not one Verse would name. Pure. */
export function routeOf(pathname) {
  const r = String(pathname || '').split(/[?#]/)[0].split('/')[2] || '';
  return ROUTE_RE.test(r) ? r.toLowerCase() : '';
}

/** Count one answer. Never throws: a review counter must not break the request it counts. */
export async function noteHit(env, pathname, status, ms, now = Date.now()) {
  const kinds = kindsOf(status, ms), route = routeOf(pathname);
  if (!kinds.length || !route || !env || !env.DB) return 0;
  const hour = hourOf(now), took = Math.max(0, Math.round(Number(ms) || 0));
  let n = 0;
  for (const kind of kinds) {
    const bump = () => env.DB.prepare(BUMP).bind(hour, route, kind, took).run();
    try { await bump(); n++; } catch (e) {
      if (!/no such table/i.test(String(e && e.message))) continue;
      try { await env.DB.prepare(TABLE).run(); await bump(); n++; } catch (_) {}
    }
  }
  return n;
}
