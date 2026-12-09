// POST /code/seats {do:'issue', name} from the owner's existing session or key. The token is returned once and stored
// only as the keyed hash every team seat already uses (functions/api/team.js). No new Cloudflare secret.
// The seat pushes refs/heads/cr/<name>/<slug> and nothing else (lib/codestore.js builderBlocked).
// POST {do:'revoke', name} clears the hash. GET lists names and whether each is off, never a token.
// WHAT A STRANGER COULD MAKE THIS DO: nothing. Without the owner session the answer is 401 and no row is written.
import { ownerOk } from '../../lib/guard.js';
import { issueBuilderSeat, revokeBuilderSeat, listBuilderSeats } from '../api/team.js';

const H = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' };
const json = (o, status = 200) => Response.json(o, { status, headers: H });
const out = (r) => { const { status, ...body } = r; return json(body, status || 200); };

export async function onRequest({ request, env, now = Date.now() }) {
  if (!(await ownerOk(request, env).catch(() => false))) return json({ ok: false, why: 'key-not-a-member', say: 'only the owner session can issue or revoke a builder seat' }, 401);
  if (!env || !env.DB) return json({ ok: false, why: 'store-not-set-up', say: 'the team database is not set up' }, 503);
  if (request.method === 'GET') return json(await listBuilderSeats(env, now));
  if (request.method !== 'POST') return json({ ok: false, say: 'GET lists builder seats; POST issues or revokes one' }, 405);
  let b = null; try { b = await request.json(); } catch (_) { b = null; }
  const op = String((b && b.do) || 'issue');
  if (op === 'list') return out(await listBuilderSeats(env, now));
  if (op === 'revoke') return out(await revokeBuilderSeat(env, b || {}, now));
  if (op === 'issue') return out(await issueBuilderSeat(env, b || {}, now));
  return json({ ok: false, say: 'do is issue, revoke or list' }, 400);
}
