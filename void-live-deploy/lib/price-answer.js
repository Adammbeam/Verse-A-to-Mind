// price-answer: a coin, share or index price asked of /api/answer, which used to go to the model and come back "I'm not able to provide
// the current Bitcoin price" or "nothing on the web". Answered here, before the cache and the model, from the same quote the Markets page
// shows (functions/api/markets.js quoteBody: its edge cache, its rate limit, its named source). The ask is read by the cards' own parsers
// (skills/crypto.js coinOf, skills/stocks.js stockAsk), so "what is bitcoin" or "beef stock" stay with the rest of the engine.
// A coin priced in another currency than dollars is left to the rest of the engine. A source that does not answer is said; nothing is invented. Never cached here.
import { coinOf, tickerOf } from '../skills/crypto.js';
import { stockAsk } from '../skills/stocks.js';
import { resolve, fmtPrice, fmtMove } from './markets.js';

/** what a price ask names: { r, amount } (r is lib/markets.js resolve's symbol) or null. Pure. */
export function priceOf(ask) {
  const t = String(ask || '').trim().replace(/\s+/g, ' ');
  if (!t || t.length > 80) return null;
  const c = coinOf(t);
  if (c) {
    if (c.vs !== 'usd' || c.unknown) return null;
    const sym = tickerOf(c.id), r = sym ? resolve(sym) : null;
    return r && r.kind === 'crypto' ? { r, amount: c.amount || 1 } : null;
  }
  const s = stockAsk(t);
  return s && (s.kind === 'stock' || s.kind === 'index') ? { r: s, amount: 1 } : null;
}

const money = (v, cur) => (cur === 'USD' ? '$' + fmtPrice(v) : fmtPrice(v) + ' ' + (cur || ''));

/** the answer's words for a quote (functions/api/markets.js lookQuote's shape). Pure. */
export function priceWords(p, q) {
  const label = q.name && q.name !== q.sym ? q.name + ' (' + q.sym + ')' : q.sym;
  const cur = q.kind === 'index' ? '' : q.currency || 'USD';
  const each = q.kind === 'index' ? fmtPrice(q.price) + ' points' : money(q.price, cur);
  const head = p.amount !== 1 ? p.amount + ' ' + label + ' is about ' + money(q.price * p.amount, cur) + ' (' + each + ' each)' : label + ': ' + each;
  const move = q.change != null && q.pct != null ? ', ' + fmtMove(q.change, q.pct) + ' from the last close' : '';
  return head + move + '. From ' + (q.source || 'the free price sources') + (q.stale ? ', the last price saved' : '') + '; prices can be delayed 15 minutes or more. Not advice.';
}

/** the whole reply for a price ask, or null when it is not one. quote(r) returns the Markets quote body; now is injectable for tests. */
export async function priceAnswer(ask, quote, { now = new Date() } = {}) {
  const p = priceOf(ask);
  if (!p) return null;
  const at = now.toISOString(), skill = p.r.kind === 'crypto' ? 'crypto' : 'stocks', page = '/markets/?s=' + encodeURIComponent(p.r.sym);
  const out = (answer, extra = {}) => ({ answer, sources: [], at, route: 'skill', skill, source: 'skill:' + skill, page, ...extra });
  let q = null;
  try { q = await quote(p.r); } catch (_) { q = null; }
  if (!q || !q.ok || !Number.isFinite(q.price)) return out(null, { note: (q && q.say) || "the price sources didn't answer just now" });
  return out(priceWords(p, q), { sources: [{ title: 'Verse Markets: ' + (q.name || q.sym), url: 'https://a-to-mind.com' + page }] });
}
