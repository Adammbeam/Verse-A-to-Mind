/**
 * invest skill: "should I buy bitcoin", "is bitcoin a good investment now", "is it a good time to buy ethereum", "is tesla stock worth buying".
 * Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }
 * Not the Yes or No game: the ask is about money, so the card is the live price (the same ticking quote the price cards use), the 24 hour and
 * one year change, where the price sits in its 52 week range, and a short balanced take on risk and position size. Every number is the quote's
 * own (Verse's /api/markets, one year of closes); the only outside figure is the 2-5% allocation range Fidelity Institutional publishes for bitcoin.
 * The take is read-only: no trade, no order, and one short "not financial advice".
 */
import { resolve, NAMES, fmtPrice, fmtDay } from '../lib/markets.js';
import { mount as mountLive } from '../lib/live-quote.js';

const SYMS = new Set(NAMES.map(([s]) => s));
const MONEY = /\b(?:invest(?:ment|ing)?|stocks?|shares?|etf|index fund|portfolio)\b/;
const ACT = '(?:buy(?:ing)?|invest(?:ing)?\\s+in|put\\s+money\\s+in|get\\s+into|buy\\s+into|sell(?:ing)?|hold(?:ing)?|own(?:ing)?)';
const TAIL = '(?:\\s+(?:right\\s+now|now|today|currently|at\\s+the\\s+moment|this\\s+week|this\\s+month|this\\s+year|in\\s+2026))*';
const FORMS = [
  new RegExp('^(?:should|could|can|shall|would)\\s+i\\s+' + ACT + '\\s+(.+?)' + TAIL + '$', 'i'),
  new RegExp('^is\\s+(?:it|now|today|this)(?:\\s+(?:a|the))?(?:\\s+(?:good|bad|right|smart|wise|safe|great))?\\s+(?:time|idea|moment)\\s+to\\s+' + ACT + '\\s+(.+?)' + TAIL + '$', 'i'),
  new RegExp('^is\\s+(.+?)\\s+(?:a|an)\\s+(?:good|bad|smart|safe|great|wise|decent|solid|risky|worthwhile)\\s+(?:investment|buy|bet|purchase|stock|hold|time\\s+to\\s+buy)' + TAIL + '$', 'i'),
  new RegExp('^is\\s+(.+?)\\s+worth\\s+(?:buying|investing\\s+in|holding)' + TAIL + '$', 'i'),
  new RegExp('^is\\s+it\\s+worth\\s+(?:buying|investing\\s+in)\\s+(.+?)' + TAIL + '$', 'i'),
];
const typed = (w) => /^\$[a-z]{1,5}$/i.test(w) || /^[A-Z]{2,5}$/.test(w);

/** the coin, stock or index an investment ask is about ({ kind, sym, name }), or null. Pure. */
export function investAsk(text) {
  const raw = String(text || '').replace(/\s+/g, ' ').replace(/[?!.]+$/, '').trim(); if (!raw || raw.length > 90 || /\bor\b/i.test(raw)) return null;
  for (const re of FORMS) {
    const m = re.exec(raw); if (!m) continue;
    const word = m[1].replace(/^the\s+/i, '').replace(/^(?:some|any|more|a\s+bit\s+of|shares?\s+(?:of|in)|stock\s+in|stock\s+of)\s+/i, '').replace(/\s+(?:stocks?|shares?|etf|coin|crypto|cryptocurrency)$/i, '').trim();
    const r = word && resolve(word.replace(/^\$/, '')); if (!r) continue;
    if (r.kind === 'crypto') return r;
    // a name like "apple" or "tesla" is a stock only when the ask talks money; a typed ticker or an index always is
    if ((r.kind === 'stock' && (typed(word) || (SYMS.has(r.sym) && MONEY.test(raw.toLowerCase())))) || r.kind === 'index') return r;
  }
  return null;
}

const pct = (x) => (x >= 0 ? '+' : '\u2212') + Math.abs(x).toFixed(1) + '%';
/** what one year of closes says: { year (percent), fromHigh, inRange (0-1), swing (high over low) }; null without a year. Pure. */
export function yearOf(j) {
  const pts = (j && j.points) || [], first = pts.length > 1 ? pts[0][1] : null, p = j && j.price;
  if (!(first > 0) || !(p > 0)) return null;
  const hi = Number.isFinite(j.hi52) ? Math.max(j.hi52, p) : null, lo = Number.isFinite(j.lo52) ? Math.min(j.lo52, p) : null;
  return { year: (p / first - 1) * 100, hi, lo, fromHigh: hi ? (p / hi - 1) * 100 : null, inRange: hi && lo && hi > lo ? (p - lo) / (hi - lo) : null, swing: hi && lo ? hi / lo : null };
}
/** the balanced take, as short lines: [what the year says, the risk, the size]. kind is crypto | stock | index. Pure. */
export function take(kind, y, fmt) {
  const out = [];
  if (y) {
    const down = y.year <= -15, up = y.year >= 15;
    const a = down ? 'Down ' + Math.abs(y.year).toFixed(0) + '% over the year' + (y.fromHigh != null ? ' and ' + Math.abs(y.fromHigh).toFixed(0) + '% under its high' : '') + ': cheaper than a year ago, but a year of falling does not show it has stopped.'
      : up ? 'Up ' + y.year.toFixed(0) + '% over the year' + (y.fromHigh != null && y.fromHigh > -5 ? ', at its high' : '') + ': the run is already in the price, so a new buyer starts without a cushion.'
      : 'Within 15% either way over the year (' + pct(y.year) + '): no clear trend to lean on.';
    out.push(a);
    if (y.swing && y.lo && y.hi) out.push('In the last year it traded between ' + fmt(y.lo) + ' and ' + fmt(y.hi) + ', ' + y.swing.toFixed(1) + '\u00d7 apart: only put in what you can watch do that.');
  }
  out.push(kind === 'crypto' ? 'Size: a common range is 2\u20135% of what you invest, money you will not need for years, bought in steps rather than all at once. Not financial advice.'
    : kind === 'index' ? 'Size: an index spreads the risk over many companies; still buy in steps and keep money you need soon out of it. Not financial advice.'
    : 'Size: one company is a concentrated bet, so keep it a small slice and buy in steps rather than all at once. Not financial advice.');
  return out;
}

async function run(text, api) {
  const { showPage, esc } = api;
  const r = investAsk(text); if (!r) return 'none';
  const crypto = r.kind === 'crypto', money = crypto ? (x) => new Intl.NumberFormat([], { style: 'currency', currency: 'USD', maximumFractionDigits: x < 1 ? 6 : 2 }).format(x) : fmtPrice;
  const el = showPage((p) => { p.innerHTML = '<h2>' + esc(r.name || r.sym) + '</h2><div class="sub">\u2026</div>'; if (p.dataset) p.dataset.page = '/markets/?s=' + encodeURIComponent(r.sym); });
  try {
    const res = await fetch('/api/markets?s=' + encodeURIComponent(r.sym) + '&r=1y');
    const j = await res.json();
    if (!api._pageStill(el)) return 'invest';
    if (!j || !j.ok || !(j.price > 0)) throw new Error('no quote');
    const y = yearOf(j), up24 = j.pct >= 0, col = (x) => (x >= 0 ? '#7fd6a0' : '#ff8a8a');
    el.innerHTML = '<h2>' + esc(j.name || r.name || r.sym) + '</h2>'
      + '<div data-vq="price" class="vq-price" style="font-size:48px;font-weight:300;line-height:1.15;margin:6px 16px 4px">' + esc(money(j.price)) + '</div>'
      + '<p data-vq="chg" style="color:' + col(j.pct) + '">' + (Number.isFinite(j.pct) ? (up24 ? '+' : '') + j.pct.toFixed(2) + '% in 24 hours' : '') + '</p>'
      + (y ? '<p style="color:' + col(y.year) + '">' + esc(pct(y.year)) + ' over 1 year</p>' : '')
      + take(r.kind, y, money).map((l) => '<p>' + esc(l) + '</p>').join('')
      + '<div data-vq="time" style="font-size:13px;opacity:.85"></div>'
      + '<div class="src" data-vq="src" data-dated="1">Source: ' + esc(j.source || (crypto ? 'CoinGecko via Verse' : 'Markets')) + (j.asOf ? ' \u00b7 as of ' + esc(fmtDay(j.asOf)) : '') + '</div>';
    mountLive(el, { sym: r.sym, kind: r.kind, vs: 'usd', fmt: money, price: j.price, change: j.pct, at: j.tradeAt || j.asOf, day: !crypto && !j.tradeAt, source: j.source, still: () => api._pageStill(el) });
  } catch (_) {
    if (!api._pageStill(el)) return 'none';
    el.innerHTML = '<h2>' + esc(r.name || r.sym) + '</h2><p>The price service didn\'t answer just now. Ask again in a moment.</p>';
  }
  return 'invest';
}

export default {
  name: 'invest',
  examples: ['should i buy bitcoin', 'is bitcoin a good investment now', 'is it a good time to buy ethereum', 'is tesla stock worth buying'],
  nearMisses: ['should i buy a car', 'should i go', 'should i rent or buy', 'is exercise a good habit', 'buy bitcoin'],
  match(lower, text) { return !!investAsk(text || lower); },
  run
};
