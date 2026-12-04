// GET /api/review/latest: Verse's newest nightly trace review (lib/trace-review.js): what went wrong in its last 24 hours and what it will
// change, with the counts it was written from. Public: the record is whitelisted field by field (publicView), and it holds only counts,
// short shas, route names, job ids and the review's own words, never an ask, a key or anything a request carried. Read-only, no model call.
import { latestReview, publicView } from '../../../lib/trace-review.js';
import { jsonNoStore, jsonOkCached } from '../../../lib/http.js';

export async function onRequestGet({ env }) {
  let rec = null;
  try { rec = publicView(await latestReview(env)); } catch (_) { return jsonNoStore({ ok: false, note: 'the review is unavailable right now' }, 503); }
  if (!rec) return jsonNoStore({ ok: false, note: 'no nightly review yet: the first one is written after 04:00 UTC' }, 404);
  return jsonOkCached(rec, 200, 300);
}
