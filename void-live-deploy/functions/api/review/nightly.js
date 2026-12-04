// POST /api/review/nightly (owner token): run Verse's nightly trace review now (lib/trace-review.js). The verse-cron Worker (void-cron/) knocks
// here once a night; the five-minute tick (functions/api/automations/tick.js) runs the same review as its safety net. The review is claimed
// once per UTC day, so two knocks never post twice. ?force=1 skips the hour gate (for proving it live), never the once-a-day claim.
import { ownerOk } from '../../../lib/guard.js';
import { reviewTick, publicView } from '../../../lib/trace-review.js';
import { verseSays } from '../team.js';
import { jsonNoStore } from '../../../lib/http.js';

export async function onRequestPost({ request, env, now = Date.now() }) {
  if (!(await ownerOk(request, env))) return new Response('no', { status: 401 });
  const force = new URL(request.url).searchParams.get('force') === '1';
  try {
    const r = await reviewTick(env, now, { force, postFn: (m) => verseSays(env, m) });
    return jsonNoStore({ ok: true, done: r.done, day: r.day, ...(r.why ? { why: r.why } : {}), ...(r.review ? { review: publicView(r.review) } : {}) });
  } catch (_) { return jsonNoStore({ ok: false, note: 'the review did not run' }, 500); }
}
