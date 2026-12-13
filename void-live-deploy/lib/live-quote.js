// A price that moves while its card is open (owner, 2026-12-13: "the price must be live and dynamic to real time").
// A coin streams from Coinbase Exchange's public ticker socket; if that is refused or silent, Kraken's v2 ticker socket; then short polling of
// Coinbase's public REST ticker; then Verse's own /api/markets (CoinGecko or Yahoo, kept two minutes at the edge), which is also the one feed for a
// share or an index (no free keyless browser socket exists for those: Stooq and Yahoo refuse a page's cross-origin call). Every feed is keyless and
// answers a browser's CORS (checked from a page on a-to-mind.com, 2026-12-13). The card's art box becomes the real last 24 hours, growing with each
// tick; the price flashes green or red on a move; the 24h change, high, low and volume come from the same feed; the footer says when it last moved.
// If every feed fails the card keeps its last real price and says when that was. The sockets close when the card is no longer the page.
// Pure: productOf, parseCoinbase, parseKraken, applyTick, addPoint, mergePoints, sparkPath. The DOM half: mount, paint, liveFrame.
import { COINS } from './markets.js';

const CB_WS = 'wss://ws-feed.exchange.coinbase.com', KR_WS = 'wss://ws.kraken.com/v2', CB_REST = 'https://api.exchange.coinbase.com/products/';
const FIAT = ['USD', 'EUR', 'GBP'], H24 = 25 * 3600e3;
const pos = (x) => { const v = Number(x); return Number.isFinite(v) && v > 0 ? v : null; };
const when = (s) => { const t = Date.parse(s); return Number.isFinite(t) ? t : 0; };

/** the Coinbase product for a listed coin priced in dollars, euros or pounds ('BTC-USD'), or ''. Pure. */
export const productOf = (sym, vs = 'usd') => (COINS[sym] && FIAT.includes(String(vs).toUpperCase()) ? sym + '-' + String(vs).toUpperCase() : '');
/** one tick { price, open, high, low, vol, at } from a Coinbase ticker message for this product, or null. Pure. */
export function parseCoinbase(m, product) {
  if (!m || m.type !== 'ticker' || m.product_id !== product || !pos(m.price)) return null;
  return { price: pos(m.price), open: pos(m.open_24h), high: pos(m.high_24h), low: pos(m.low_24h), vol: pos(m.volume_24h), at: when(m.time) };
}
/** the same from a Kraken v2 ticker message for this pair ('BTC/USD'), or null. Pure. */
export function parseKraken(m, pair) {
  const d = m && m.channel === 'ticker' && Array.isArray(m.data) && m.data[0];
  if (!d || d.symbol !== pair || !pos(d.last)) return null;
  return { price: pos(d.last), open: Number.isFinite(d.change) ? pos(d.last - d.change) : null, high: pos(d.high), low: pos(d.low), vol: pos(d.volume), at: when(d.timestamp) };
}
/** the quote with a tick laid over it: the price, which way it moved, the 24h change from the feed's own 24h open. Pure. */
export function applyTick(s, t) {
  if (!t || !(t.price > 0)) return s;
  const open = t.open != null ? t.open : s.open, hi = t.high != null ? t.high : Math.max(s.high || 0, t.price) || null, lo = t.low != null ? t.low : Math.min(s.low || Infinity, t.price);
  return { ...s, prev: s.price == null ? null : s.price, price: t.price, open, high: hi, low: Number.isFinite(lo) ? lo : null, vol: t.vol != null ? t.vol : s.vol, at: t.at || s.at || 0,
    day: t.day == null ? s.day : t.day, dir: s.price == null || t.price === s.price ? 0 : t.price > s.price ? 1 : -1, chg: open ? t.price - open : null, pct: open ? (t.price / open - 1) * 100 : null };
}
/** the series with one more price: a new point every 15 s, the last one moved in between; the window stays 25 hours. Pure. */
export function addPoint(pts, at, price, gap = 15000) {
  const out = pts.filter((p) => p[0] >= at - H24), last = out[out.length - 1];
  if (last && at - last[0] < gap) out[out.length - 1] = [last[0], price]; else out.push([at, price]);
  return out;
}
/** a fetched history under the points the ticks already made: the history up to its last time, the ticks after it. Pure. */
export function mergePoints(hist, live) { const end = hist.length ? hist[hist.length - 1][0] : 0; return hist.concat(live.filter((p) => p[0] > end)); }
/** the line, the area under it, the 24h-open guide and the last point (as percents of the box) for a series. Pure. */
export function sparkPath(pts, open, w = 520, h = 150, pad = 12) {
  const v = pts.filter((p) => Array.isArray(p) && Number.isFinite(p[1])); if (v.length < 2) return null;
  const t0 = v[0][0], ts = v[v.length - 1][0] - t0 || 1, ys = v.map((p) => p[1]).concat(open ? [open] : []), lo = Math.min(...ys), sp = Math.max(...ys) - lo || 1;
  const X = (t) => pad + (t - t0) / ts * (w - 2 * pad), Y = (p) => h - pad - (p - lo) / sp * (h - 2 * pad), line = v.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(' ');
  const last = v[v.length - 1], gy = open ? Y(open).toFixed(1) : null;
  return { line, area: line + ' L' + X(last[0]).toFixed(1) + ' ' + h + ' L' + X(t0).toFixed(1) + ' ' + h + ' Z', guide: gy ? 'M0 ' + gy + ' L' + w + ' ' + gy : '', x: X(last[0]) / w * 100, y: Y(last[1]) / h * 100 };
}

/**
 * Start the feed for one symbol. emit(tick) for every price; source(name, polling) when the feed in use changes (null: all failed). Returns stop().
 * o: { sym, vs, kind, still, emit, source, WS, f, set, clear } (WS, f, set and clear are for a test's own sockets and clock).
 */
export function startFeed(o) {
  const { sym, vs = 'usd', kind = 'crypto', emit, source = () => {}, still = () => true } = o;
  const WS = o.WS !== undefined ? o.WS : typeof WebSocket !== 'undefined' ? WebSocket : null, f = o.f !== undefined ? o.f : typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null;
  const set = o.set || ((fn, d) => setTimeout(fn, d)), clear = o.clear || clearTimeout, product = kind === 'crypto' ? productOf(sym, vs) : '', pair = sym + '/' + vs.toUpperCase();
  const socket = (url, sub, parse) => (push, fail) => {
    let s, closed = false; try { s = new WS(url); } catch (_) { fail(); return () => {}; }
    s.onopen = () => s.send(JSON.stringify(sub));
    s.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (_) { return; } const t = parse(m); if (t) push(t); else if (m && (m.type === 'error' || m.success === false)) fail(); };
    s.onerror = () => {}; s.onclose = () => { if (!closed) fail(); };
    return () => { closed = true; try { s.close(); } catch (_) {} };
  };
  const poll = (every, one) => (push, fail) => {
    let on = true, bad = 0, h; const go = async () => { if (!on) return; try { const t = await one(); if (!t) throw new Error('no price'); bad = 0; if (on) push(t); } catch (_) { if (++bad >= 3) { on = false; return fail(); } } if (on) h = set(go, every); };
    go(); return () => { on = false; clear(h); };
  };
  const json = async (u) => { const r = await f(u); if (!r.ok) throw new Error('status ' + r.status); return r.json(); };
  const ladder = [];
  if (WS && product) ladder.push({ name: 'Coinbase', open: socket(CB_WS, { type: 'subscribe', product_ids: [product], channels: ['ticker'] }, (m) => parseCoinbase(m, product)) });
  if (WS && product) ladder.push({ name: 'Kraken', open: socket(KR_WS, { method: 'subscribe', params: { channel: 'ticker', symbol: [pair] } }, (m) => parseKraken(m, pair)) });
  if (f && product) { let n = 0, st = {}; ladder.push({ name: 'Coinbase', polling: true, note: 'every 4 seconds', open: poll(4000, async () => { const [t, s] = await Promise.all([json(CB_REST + product + '/ticker'), n++ % 15 ? Promise.resolve(null) : json(CB_REST + product + '/stats').catch(() => null)]); if (s) st = { open: pos(s.open), high: pos(s.high), low: pos(s.low), vol: pos(s.volume) }; return pos(t.price) ? { price: pos(t.price), ...st, at: when(t.time) } : null; }) }); }
  if (f) ladder.push({ name: 'Verse markets', polling: true, note: 'every 30 seconds', open: poll(30000, async () => { const j = await json('/api/markets?s=' + encodeURIComponent(sym) + '&r=1d'); return j && j.ok && pos(j.price) ? { price: j.price, open: pos(j.prev), high: pos(j.dayHigh), low: pos(j.dayLow), vol: pos(j.volume), at: j.tradeAt || j.asOf || 0, day: !j.tradeAt, points: j.points, cap: pos(j.cap), src: j.source } : null; }) });
  let dead = false, k = -1, close = null, retries = 0, guard = null, idle = null;
  const stop = () => { dead = true; if (close) close(); close = null; clear(guard); clear(idle); };
  const watch = () => { idle = set(() => { if (dead) return; if (!still()) stop(); else watch(); }, 5000); }; // a quiet feed still ends with its card
  const go = (again) => {
    if (dead) return; if (close) close(); close = null; clear(guard);
    if (!again) { k++; retries = 0; } const s = ladder[k]; if (!s) { source(null); return; }
    let got = false; if (!again) source(s.name, s.note || '');
    const fail = () => { if (dead) return; if (got && retries++ < 3) set(() => go(true), 1500 * retries); else go(false); };
    guard = set(() => { if (!got) fail(); }, 10000);
    close = s.open((t) => { if (dead) return; if (!still()) { stop(); return; } if (!got) { got = true; clear(guard); retries = 0; } emit(t); }, fail);
  };
  watch(); go(false); return stop;
}

/** the last 24 hours of a symbol as [ms, price] points, or []: Coinbase's 5-minute candles for a coin it lists, else Verse's own one-day chart. */
export async function history(sym, vs, kind, f = fetch) {
  try {
    const p = kind === 'crypto' ? productOf(sym, vs) : '';
    if (p) { const r = await f(CB_REST + p + '/candles?granularity=300'); if (r.ok) { const rows = await r.json(); if (Array.isArray(rows)) return rows.filter((c) => pos(c[4])).map((c) => [c[0] * 1000, c[4]]).sort((a, b) => a[0] - b[0]); } }
    const r = await f('/api/markets?s=' + encodeURIComponent(sym) + '&r=1d'), j = r.ok ? await r.json() : null;
    return j && j.ok && Array.isArray(j.points) ? j.points : [];
  } catch (_) { return []; }
}

// ---- the card's DOM
const CSS = '.vq-price{transition:color .9s ease-out;font-variant-numeric:tabular-nums}.vq-price[data-flash=up]{color:#4ade80;transition:none}.vq-price[data-flash=down]{color:#ff6b6b;transition:none}'
  + '.vq-live{display:inline-block;width:7px;height:7px;margin-right:6px;border-radius:50%;background:#4ade80;box-shadow:0 0 6px #4ade80;vertical-align:middle}.vq-live[data-off]{background:#8b8fa3;box-shadow:none}'
  + '.vq-art{position:absolute;inset:0}.vq-art svg{position:absolute;inset:0}.vq-dot{position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:var(--vq,#4ade80);box-shadow:0 0 0 0 var(--vq,#4ade80);animation:vq-pulse 2s ease-out infinite}'
  + '@keyframes vq-pulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--vq,#4ade80) 60%,transparent)}100%{box-shadow:0 0 0 12px transparent}}@media (prefers-reduced-motion:reduce){.vq-price{transition:none}.vq-dot{animation:none}}';
let styled = false;
function style() { if (styled || typeof document === 'undefined') return; styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
const setText = (n, t) => { if (!n) return; if (n.firstChild && n.firstChild.nodeType === 3 && !n.firstChild.nextSibling) { if (n.firstChild.nodeValue !== t) n.firstChild.nodeValue = t; } else if (n.textContent !== t) n.textContent = t; }; // text nodes, not new children: the stage's observer re-reads a card on every child change
const SVG = 'http://www.w3.org/2000/svg', clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
const short = (v) => (v == null ? '–' : v >= 1000 ? Math.round(v).toLocaleString('en-US') : v >= 1 ? v.toFixed(2) : String(+v.toPrecision(3)));
const big = (v) => { if (v == null) return '–'; for (const [n, s] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) if (v >= n) return +(v / n).toFixed(2) + s; return String(Math.round(v)); };
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString(), wall = (ms) => (sameDay(ms, Date.now()) ? clock(ms) : new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }));
/** [is it moving now, the card's time line, the footer's]: a coin says when it last ticked; a share or an index says the time of its last trade, or the day of its close when only the day is known. Pure but for the clock. */
export function stamp(v, now = Date.now()) {
  const s = v.s, coin = v.kind === 'crypto';
  if (s.day && !coin) { const d = new Date(s.at).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); return [false, 'Close ' + d, 'close ' + d]; }
  return [coin ? v.live : v.live && now - s.at < 20 * 60e3, (coin ? (v.live ? 'Live \u00b7 updated ' : 'Last price ') : 'Last trade ') + wall(s.at), (coin ? (v.live ? 'live ' : 'last ') : 'last trade ') + wall(s.at)];
}
/** how a quote says when it is from: a share's last trade by its time, a coin by when it was read, anything else by the day of its close. Pure but for the clock. */
export function asOfText(q) {
  if (q.tradeAt) return 'Last trade ' + wall(q.tradeAt);
  if (q.kind === 'crypto' && q.at) return 'Updated ' + wall(Date.parse(q.at));
  return q.asOf ? 'Close ' + new Date(q.asOf).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';
}
const SITE = { Coinbase: (id) => 'https://www.coinbase.com/price/' + id, Kraken: (id) => 'https://www.kraken.com/prices/' + id };

/** the card's numbers, art and footer from its quote. Safe to call at any time; does nothing until the card has what it paints. */
export function paint(el) {
  const v = el && el._vq; if (!v || !el.querySelector) return;
  if (!el.contains(v.anchor)) { end(el); return; } // the stage shows the next answer in this same element: the live card is over, and nothing of it is painted onto the next
  const s = v.s, up = (s.chg == null ? 1 : s.chg) >= 0, col = up ? '#4ade80' : '#ff6b6b', q = (k) => el.querySelector('[data-vq="' + k + '"]'), amt = v.amount || 1;
  const price = q('price'); if (price) { setText(price, v.fmt(s.price * amt)); if (s.dir && v.flashed !== s.at + ':' + s.price) { v.flashed = s.at + ':' + s.price; price.dataset.flash = s.dir > 0 ? 'up' : 'down'; void price.offsetWidth; v.t1 = setTimeout(() => { delete price.dataset.flash; }, 140); } }
  const chg = q('chg'); if (chg && s.chg != null) { const sg = s.chg >= 0 ? '+' : '\u2212'; setText(chg, (s.chg >= 0 ? '\u25b2 ' : '\u25bc ') + sg + v.fmt(Math.abs(s.chg) * amt) + ' (' + sg + Math.abs(s.pct).toFixed(2) + '%) \u00b7 ' + (v.kind === 'crypto' ? '24h' : 'today')); chg.style.color = up ? '#7fd6a0' : '#ff8a8a'; }
  const [moving, line, tail] = stamp(v), time = q('time'); if (time) { time.textContent === '' && (time.innerHTML = '<i class="vq-live"></i><span></span>'); const dot = time.firstChild, sp = time.lastChild; if (dot && dot.dataset) { if (moving) delete dot.dataset.off; else dot.dataset.off = '1'; } setText(sp, line); }
    src.dataset.name = v.src; const href = SITE[v.src] ? SITE[v.src](v.id) : v.href, a = href && /^https:\/\//.test(href) ? document.createElement('a') : null;
    src.textContent = 'Source: '; if (a) { a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = v.src; src.append(a); } else src.append(v.src);
    src.append((v.note ? ' \u00b7 refreshed ' + v.note : '') + ' \u00b7 not advice');
  }
  const num = el.querySelector(':scope > .vc-foot .vc-num'); if (num) { if (num.dataset.vq0 == null) num.dataset.vq0 = num.textContent.replace(/\s*\u00b7?\s*tested.*$/i, ''); setText(num, num.dataset.vq0 + ' \u00b7 ' + (v.live ? 'live ' : 'last ') + clock(s.at)); }
  const num = el.querySelector(':scope > .vc-foot .vc-num'); if (num) { if (num.dataset.vq0 == null) num.dataset.vq0 = num.textContent.replace(/\s*\u00b7?\s*tested.*$/i, ''); setText(num, num.dataset.vq0 + ' \u00b7 ' + tail); }
  const pt = el.querySelector(':scope > .vc-foot .vc-pt'); if (pt && s.high != null) {
    if (!pt.querySelector('[data-vq-st]')) pt.innerHTML = [['H', '24 hour high'], ['L', '24 hour low'], ['V', '24 hour volume']].map(([k, t]) => '<span title="' + t + '">' + k + '<b data-vq-st="' + k + '"> </b></span>').join(''); // void-review: ok: fixed one-letter labels, no outside text
    setText(pt.querySelector('[data-vq-st=H]'), short(s.high)); setText(pt.querySelector('[data-vq-st=L]'), short(s.low)); setText(pt.querySelector('[data-vq-st=V]'), big(s.vol));
  }
  const box = el.querySelector(':scope > .vc-art'), p = sparkPath(v.pts, s.open); if (box && p) {
    let a = box.querySelector('.vq-art');
    for (const n of [...box.children]) if (n !== a) n.remove(); box.classList.remove('vc-sealed'); // the frame's own picture (its seal arrives a moment after the frame) is not this card's art
    if (!a) {
      box.dataset.vq = '1'; a = document.createElement('div'); a.className = 'vq-art';
      const svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('viewBox', '0 0 520 150'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Price over the last 24 hours');
      for (const [c, at] of [['guide', { fill: 'none', 'stroke-dasharray': '3 5', 'stroke-width': '1', opacity: '.35' }], ['area', { stroke: 'none', opacity: '.14' }], ['line', { fill: 'none', 'stroke-width': '2' }]]) { const e = document.createElementNS(SVG, 'path'); e.setAttribute('class', c); e.setAttribute('vector-effect', 'non-scaling-stroke'); for (const k in at) e.setAttribute(k, at[k]); svg.appendChild(e); }
      const dot = document.createElement('i'); dot.className = 'vq-dot'; a.append(svg, dot); box.appendChild(a);
    }
    const g = (c) => a.querySelector('.' + c); a.style.setProperty('--vq', col);
    for (const [c, d] of [['line', p.line], ['area', p.area], ['guide', p.guide]]) { g(c).setAttribute('d', d); if (c !== 'guide') g(c).setAttribute(c === 'line' ? 'stroke' : 'fill', col); else g(c).setAttribute('stroke', '#c9cede'); }
    const dot = g('vq-dot'); dot.style.left = p.x + '%'; dot.style.top = p.y + '%';
  }
}
function end(el) { if (el._vqStop) el._vqStop(); el._vq = null; el._vqStop = null; delete el.dataset.liveQuote; }
/** card-frame calls this after it draws a card's frame, so the art and the footer are the live ones (the frame is drawn again on its own schedule). */
export const liveFrame = (el) => { if (el && el._vq) paint(el); };

/**
 * Make a card's price live. el holds [data-vq=price|chg|time|src]; o: { sym, vs, kind, id, amount, fmt, price, change (24h percent or null), at, source, still }.
 * Returns the stop function (also kept on el). A page with no document (a test) mounts nothing.
 */
export function mount(el, o) {
  if (typeof document === 'undefined' || !el || !el.querySelector) return null;
  style();
  const open = pos(o.price) && Number.isFinite(o.change) ? o.price / (1 + o.change / 100) : null;
  const v = el._vq = { id: o.id || '', fmt: o.fmt, amount: o.amount || 1, s: applyTick({ price: null, open, at: o.at || Date.now(), day: !!o.day }, { price: o.price, at: o.at || Date.now() }), pts: [], live: false, src: o.source || '', note: '', kind: o.kind || 'crypto', href: o.href || '' };
  const anchor = v.anchor = el.querySelector('[data-vq="price"]'); if (!anchor) { el._vq = null; return null; }
  el.dataset.liveQuote = o.sym; let tick = 0;
  const later = () => { if (!tick) tick = setTimeout(() => { tick = 0; paint(el); }, 200); };
  const stop = startFeed({ sym: o.sym, vs: o.vs, kind: o.kind, still: () => el.contains(anchor) && (!o.still || o.still()),
    emit: (t) => { if (t.src) { v.src = t.src; v.fixed = true; } v.s = applyTick(v.s, { ...t, at: t.at || Date.now() }); v.pts = t.points ? t.points : addPoint(v.pts, v.s.at || Date.now(), v.s.price); v.live = true; later(); },
    source: (name, note) => { if (name) { if (!v.fixed) v.src = name; v.note = note; } else v.live = false; later(); } });
  history(o.sym, o.vs, o.kind || 'crypto').then((h) => { if (h.length > 1) { v.pts = mergePoints(h, v.pts); later(); } });
  el._vqStop = () => { stop(); clearTimeout(tick); clearTimeout(v.t1); };
  paint(el); return el._vqStop;
}
