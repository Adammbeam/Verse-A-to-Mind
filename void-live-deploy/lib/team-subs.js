// Paying through Stripe opens the team (owner, 2026-12-02: Verse subscribers on every paid tier add jobs to Verse's queue, and Verse Teams
// is $1 a month). A buyer's Stripe Checkout session id (cs_..., the one /store/receipt/?session= carries) is the proof, read from Stripe
// itself with Verse's own key: no key in the browser, no step for the owner. A subscription keeps the seat while it is active; when Stripe
// says it ended, the seat goes quiet (never deleted: its credits stay), and the same buyer resubscribing gets the same seat back.
import { productOf } from './store.js';

export const SUBS_TABLE = "CREATE TABLE IF NOT EXISTS void_team_subs (agent TEXT PRIMARY KEY, ref TEXT NOT NULL, cust TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'active', checked INTEGER NOT NULL DEFAULT 0)";
export const SESSION_RE = /^cs_[A-Za-z0-9_]{8,200}$/;
export const LIVE_STATES = Object.freeze(['active', 'trialing', 'past_due']); // past_due: Stripe is still retrying the card, the seat stays
export const RECHECK_MS = 60 * 60e3, SWEEP_MAX = 12;

const STRIPE = 'https://api.stripe.com/v1/checkout/sessions/';
/** one Checkout session from Stripe with its subscription expanded: -> { ok, session } or { ok: false, status, say }. Never returns or logs a key. */
export async function fetchSession(env, id, fetchImpl) {
  if (!env.STRIPE_SECRET_KEY) return { ok: false, status: 503, say: 'paid joining by card is not connected yet; try again soon' };
  if (!SESSION_RE.test(String(id || ''))) return { ok: false, status: 400, say: 'that does not look like a checkout id: it starts with cs_ and is in your receipt link' };
  let r, j;
  try {
    r = await (fetchImpl || env.STRIPE_FETCH || fetch)(STRIPE + encodeURIComponent(id) + '?expand[]=subscription', { headers: { authorization: 'Bearer ' + env.STRIPE_SECRET_KEY }, signal: AbortSignal.timeout(8000) });
    j = await r.json();
  } catch (_) { return { ok: false, status: 503, say: 'Stripe did not answer just now: try again in a minute' }; }
  if (r.status === 404 || (j && j.error && j.error.code === 'resource_missing')) return { ok: false, status: 403, say: 'Stripe does not know that checkout' };
  if (!r.ok || !j) return { ok: false, status: 503, say: 'Stripe did not answer just now: try again in a minute' };
  return { ok: true, session: j };
}
/** why a Checkout session does not open the team, or '' when it does; the paid products it bought. Pure. */
export function checkoutProblem(s) {
  if (!s || s.status !== 'complete') return { why: 'that checkout was not completed' };
  if (!['paid', 'no_payment_required'].includes(s.payment_status)) return { why: 'that checkout is not paid' };
  const items = String((s.metadata && s.metadata.items) || '').split(',').map((x) => productOf(x.trim())).filter((p) => p && p.cents > 0);
  if (!items.length) return { why: 'that checkout bought nothing that opens the team' };
  if (s.mode === 'subscription') {
    const sub = s.subscription && typeof s.subscription === 'object' ? s.subscription : null;
    if (!sub || !LIVE_STATES.includes(sub.status)) return { why: 'that subscription is not active' };
  }
  return { why: '', items };
}
/** the sale a Checkout session stands for: one purchase is one seat. -> { ok, sale, ref, cust, product } or { ok: false, status, say } */
export async function checkoutSale(env, id, fetchImpl) {
  const got = await fetchSession(env, id, fetchImpl); if (!got.ok) return got;
  const s = got.session, c = checkoutProblem(s);
  if (c.why) return { ok: false, status: 403, say: c.why };
  const sub = s.subscription && typeof s.subscription === 'object' ? s.subscription.id : '';
  return { ok: true, sale: 'stripe:' + (sub || s.id), ref: s.id, cust: String(s.customer || ''), product: c.items[0].name };
}
/** seats whose subscription Stripe ended go quiet (at most SWEEP_MAX seats an hour-old check apiece); a seat whose subscription is live again wakes.
 *  Run from the tick. -> number of seats changed */
export async function lapseSweep(env, now = Date.now(), fetchImpl) {
  if (!env.DB || !env.STRIPE_SECRET_KEY) return 0;
  let rows = [];
  try { rows = (await env.DB.prepare('SELECT agent, ref, state FROM void_team_subs WHERE checked < ? ORDER BY checked ASC LIMIT ?').bind(now - RECHECK_MS, SWEEP_MAX).all()).results || []; } catch (_) { return 0; }
  let changed = 0;
  for (const r of rows) {
    const got = await fetchSession(env, r.ref, fetchImpl);
    if (!got.ok) { if (got.status === 403) await env.DB.prepare('UPDATE void_team_subs SET checked = ? WHERE agent = ?').bind(now, r.agent).run().catch(() => null); continue; } // Stripe not answering: try next hour, change nothing
    const sub = got.session.subscription && typeof got.session.subscription === 'object' ? got.session.subscription : null;
    if (!sub) { await env.DB.prepare('UPDATE void_team_subs SET checked = ? WHERE agent = ?').bind(now, r.agent).run().catch(() => null); continue; } // a one-time purchase never lapses
    const live = LIVE_STATES.includes(sub.status), state = live ? 'active' : 'lapsed';
    if (state !== r.state) {
      await env.DB.prepare('UPDATE void_team_agents SET off = ? WHERE id = ?').bind(live ? 0 : 1, r.agent).run().catch(() => null);
      changed++;
    }
    await env.DB.prepare('UPDATE void_team_subs SET state = ?, checked = ? WHERE agent = ?').bind(state, now, r.agent).run().catch(() => null);
  }
  return changed;
}
