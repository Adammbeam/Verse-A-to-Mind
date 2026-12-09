// Answer helpful / not helpful votes: device-local storage + D1 counts for /api/miss (ask-18972).
// Only normalized asks and closed vote ids ('helpful' | 'not_helpful') are kept; no personal data or IPs.
export const VOTES = Object.freeze(['helpful', 'not_helpful']);
export const VOTE_STORE_KEY = 'a2m.void.votes.v1';
export const VOTE_MAX = 200;

/** True when `v` is one of the allowed answer votes. Pure. */
export const isVote = (v) => v === 'helpful' || v === 'not_helpful';

/** Normalize an ask string into a bounded key for device vote lookup. Pure. */
export function voteKey(ask) {
  return String(ask == null ? '' : ask)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .slice(0, 200);
}

const getStore = (s) => {
  if (s !== undefined) return s;
  try { return globalThis.localStorage || null; } catch (_) { return null; }
};

/** Read all kept device-local answer votes ({ [normalizedAsk]: vote }). Safe on missing/corrupt storage. */
export function readVotes(storage) {
  const st = getStore(storage);
  if (!st || typeof st.getItem !== 'function') return {};
  try {
    const raw = JSON.parse(st.getItem(VOTE_STORE_KEY) || '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      if (k && isVote(v)) out[k] = v;
    }
    return out;
  } catch (_) { return {}; }
}

/** Read the device-local vote for `ask`, or ''. */
export function readVote(ask, storage) {
  const k = voteKey(ask);
  if (!k) return '';
  return readVotes(storage)[k] || '';
}

/** Persist a vote for `ask` on this device, keeping at most VOTE_MAX newest entries. -> { ok, vote, changed } */
export function saveVote(ask, vote, storage) {
  const k = voteKey(ask);
  const st = getStore(storage);
  if (!k || !isVote(vote)) return { ok: false, vote: '', changed: false };
  const cur = readVotes(st);
  const changed = cur[k] !== vote;
  if (!st || typeof st.setItem !== 'function') return { ok: false, vote, changed };
  delete cur[k];
  cur[k] = vote;
  const entries = Object.entries(cur).slice(-VOTE_MAX);
  try {
    st.setItem(VOTE_STORE_KEY, JSON.stringify(Object.fromEntries(entries)));
    return { ok: true, vote, changed };
  } catch (_) {
    return { ok: false, vote, changed };
  }
}

const TABLE = 'CREATE TABLE IF NOT EXISTS void_answer_feedback (id TEXT PRIMARY KEY, ask TEXT NOT NULL, helpful INTEGER NOT NULL DEFAULT 0, not_helpful INTEGER NOT NULL DEFAULT 0, updated TEXT NOT NULL)';
const made = new WeakMap();

function ensure(env) {
  let p = made.get(env.DB);
  if (!p) {
    p = env.DB.prepare(TABLE).run().catch((e) => { made.delete(env.DB); throw e; });
    made.set(env.DB, p);
  }
  return p;
}

/** Record one helpful / not_helpful vote for a hashed ask id in D1. */
export async function noteFeedback(env, id, ask, vote, now = new Date().toISOString()) {
  if (!env || !env.DB || !isVote(vote)) throw new Error('feedback store unavailable');
  await ensure(env);
  const h = vote === 'helpful' ? 1 : 0;
  const nh = vote === 'not_helpful' ? 1 : 0;
  await env.DB.prepare(
    'INSERT INTO void_answer_feedback (id, ask, helpful, not_helpful, updated) VALUES (?, ?, ?, ?, ?) '
    + 'ON CONFLICT(id) DO UPDATE SET helpful = helpful + ?, not_helpful = not_helpful + ?, updated = excluded.updated'
  ).bind(id, ask, h, nh, now, h, nh).run();
}

/** Read answer feedback totals ordered by most not-helpful first. */
export async function readFeedback(env, limit = 100) {
  if (!env || !env.DB) return [];
  await ensure(env);
  const n = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
  const { results } = await env.DB.prepare(
    'SELECT ask, helpful, not_helpful, updated FROM void_answer_feedback ORDER BY not_helpful DESC, updated DESC LIMIT ?'
  ).bind(n).all();
  return results || [];
}
