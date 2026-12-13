/**
 * The Markets book: price alerts, a portfolio and staking, kept on this device and checked against the same live quotes the Markets page shows.
 * Pure but for load and save (a Storage given in). Nothing leaves the device; no account. Every figure is the person's own entry or a live quote:
 * the staking rate is typed by the person (no rate is assumed), and a reward is the staked amount times that rate.
 *   alert    { id, sym, dir: 'above' | 'below', price, made, fired?: ms }   rings once when the price reaches it, while the page is open
 *   holding  { sym, qty, cost?: price paid per unit, staked?: units staked, apy?: percent a year }
 */
export const KEY = 'a2m.markets.book.v1';
const MAX_ALERTS = 40, MAX_HOLDINGS = 60, BIG = 1e12;
const num = (x) => (typeof x === 'string' ? parseFloat(x.replace(/[,$\s]/g, '')) : x);
const ok = (x) => Number.isFinite(x) && x > 0 && x < BIG;
const symOf = (s) => String(s || '').trim().toUpperCase().replace(/[^A-Z0-9.^=/-]/g, '').slice(0, 14);

/** the book as saved, or an empty one; a damaged save is never fatal. Pure. */
export function load(store) {
  try { const j = JSON.parse(store.getItem(KEY) || 'null'); return clean(j); } catch (_) { return clean(null); }
}
/** a book with only well-formed rows. Pure. */
export function clean(j) {
  const alerts = [], holdings = [], seen = new Set();
  for (const a of (j && Array.isArray(j.alerts) ? j.alerts : []).slice(0, MAX_ALERTS)) { const sym = symOf(a && a.sym), price = num(a && a.price); if (sym && ok(price) && (a.dir === 'above' || a.dir === 'below')) alerts.push({ id: String(a.id || sym + a.dir + price).slice(0, 40), sym, dir: a.dir, price, made: +a.made || 0, ...(a.fired ? { fired: +a.fired } : {}) }); }
  for (const h of (j && Array.isArray(j.holdings) ? j.holdings : []).slice(0, MAX_HOLDINGS)) {
    const sym = symOf(h && h.sym), qty = num(h && h.qty); if (!sym || !ok(qty) || seen.has(sym)) continue; seen.add(sym);
    const cost = num(h.cost), staked = num(h.staked), apy = num(h.apy), row = { sym, qty };
    if (ok(cost)) row.cost = cost; if (ok(staked)) row.staked = Math.min(staked, qty); if (Number.isFinite(apy) && apy > 0 && apy <= 1000) row.apy = apy;
    holdings.push(row);
  }
  return { alerts, holdings };
}
export function save(store, book) { try { store.setItem(KEY, JSON.stringify(clean(book))); return true; } catch (_) { return false; } }

/** add an alert; returns { book, why } (why is set when it was refused). Pure. */
export function addAlert(book, { sym, dir, price }, now = Date.now()) {
  const s = symOf(sym), p = num(price);
  if (!s) return { book, why: 'Type a symbol.' }; if (!ok(p)) return { book, why: 'Type a price above zero.' };
  if (dir !== 'above' && dir !== 'below') return { book, why: 'Pick above or below.' };
  if (book.alerts.length >= MAX_ALERTS) return { book, why: 'That is ' + MAX_ALERTS + ' alerts; remove one first.' };
  if (book.alerts.some((a) => a.sym === s && a.dir === dir && a.price === p && !a.fired)) return { book, why: 'That alert is already set.' };
  return { book: { ...book, alerts: [...book.alerts, { id: s + '-' + now.toString(36) + '-' + book.alerts.length, sym: s, dir, price: p, made: now }] } };
}
export const removeAlert = (book, id) => ({ ...book, alerts: book.alerts.filter((a) => a.id !== id) });

/** which waiting alerts a new price rings: { book (those marked fired at now), rung: [alert] }. A fired alert stays on the list until removed or re-armed. Pure. */
export function checkAlerts(book, sym, price, now = Date.now()) {
  const s = symOf(sym); if (!ok(price)) return { book, rung: [] };
  const rung = book.alerts.filter((a) => !a.fired && a.sym === s && (a.dir === 'above' ? price >= a.price : price <= a.price));
  if (!rung.length) return { book, rung };
  const ids = new Set(rung.map((a) => a.id));
  return { book: { ...book, alerts: book.alerts.map((a) => (ids.has(a.id) ? { ...a, fired: now } : a)) }, rung: rung.map((a) => ({ ...a, fired: now })) };
}
/** put a fired alert back to waiting. Pure. */
export const rearm = (book, id) => ({ ...book, alerts: book.alerts.map((a) => { if (a.id !== id) return a; const { fired, ...rest } = a; return rest; }) });
/** how far a price is from an alert, as a signed percent of the price: positive when it still has to rise (or fall) that far. Pure. */
export const toGo = (a, price) => (ok(price) ? ((a.dir === 'above' ? a.price - price : price - a.price) / price) * 100 : null);

/** add or replace a holding by symbol. Pure. */
export function setHolding(book, h) {
  const row = clean({ holdings: [h] }).holdings[0]; if (!row) return { book, why: 'Type a symbol and an amount above zero.' };
  const rest = book.holdings.filter((x) => x.sym !== row.sym);
  if (rest.length >= MAX_HOLDINGS) return { book, why: 'That is ' + MAX_HOLDINGS + ' holdings; remove one first.' };
  return { book: { ...book, holdings: [...rest, row] } };
}
export const removeHolding = (book, sym) => ({ ...book, holdings: book.holdings.filter((h) => h.sym !== symOf(sym)) });

/**
 * One holding at a live quote ({ price, pct (24h or day percent) }): its value, what it gained or lost against its cost, today's move in money,
 * and what staking pays at the typed rate. Missing inputs give null, never a made-up number. Pure.
 */
export function valueOf(h, q) {
  const price = q && ok(q.price) ? q.price : null, value = price == null ? null : h.qty * price;
  const paid = h.cost != null ? h.qty * h.cost : null;
  const pct = q && Number.isFinite(q.pct) ? q.pct : null;
  const stakedQty = h.staked || 0, yearly = stakedQty && h.apy != null && price != null ? stakedQty * (h.apy / 100) : null; // units a year, paid in the same asset
  return { value, paid, gain: value != null && paid != null ? value - paid : null, gainPct: value != null && paid ? (value / paid - 1) * 100 : null,
    day: value != null && pct != null ? value - value / (1 + pct / 100) : null,
    stakedValue: price != null && stakedQty ? stakedQty * price : null, perYear: yearly, perDay: yearly == null ? null : yearly / 365, perYearValue: yearly != null && price != null ? yearly * price : null };
}
/** the portfolio's totals over the holdings that have a price: { value, paid, gain, gainPct, day, staked, perYearValue, missing: [sym] }. Pure. */
export function totals(book, quotes) {
  const t = { value: 0, paid: 0, paidOf: 0, day: 0, staked: 0, perYearValue: 0, missing: [] }, hasDay = { n: 0 };
  for (const h of book.holdings) {
    const v = valueOf(h, quotes && quotes[h.sym]);
    if (v.value == null) { t.missing.push(h.sym); continue; }
    t.value += v.value; if (v.paid != null) { t.paid += v.paid; t.paidOf += v.value; } if (v.day != null) { t.day += v.day; hasDay.n++; }
    if (v.stakedValue != null) t.staked += v.stakedValue; if (v.perYearValue != null) t.perYearValue += v.perYearValue;
  }
  return { value: t.value, paid: t.paid || null, gain: t.paid ? t.paidOf - t.paid : null, gainPct: t.paid ? (t.paidOf / t.paid - 1) * 100 : null, day: hasDay.n ? t.day : null, staked: t.staked || null, perYearValue: t.perYearValue || null, missing: t.missing };
}
/** the share of the portfolio each priced holding is, largest first: [{ sym, share }] in percent. Pure. */
export function shares(book, quotes) {
  const rows = book.holdings.map((h) => ({ sym: h.sym, v: valueOf(h, quotes && quotes[h.sym]).value })).filter((r) => r.v != null), sum = rows.reduce((a, r) => a + r.v, 0);
  return sum ? rows.map((r) => ({ sym: r.sym, share: (r.v / sum) * 100 })).sort((a, b) => b.share - a.share) : [];
}
/** the book as CSV text for a download ("symbol,amount,cost per unit,staked,rate"). Pure. */
export function toCsv(book) { return ['symbol,amount,cost per unit,staked,apy percent', ...book.holdings.map((h) => [h.sym, h.qty, h.cost ?? '', h.staked ?? '', h.apy ?? ''].join(','))].join('\n') + '\n'; }
/** the book from CSV text (the header row optional); rows that do not read are skipped. Pure. */
export function fromCsv(text) {
  const holdings = String(text || '').split(/\r?\n/).map((l) => l.split(',').map((x) => x.trim())).filter((c) => c[0] && !/^symbol$/i.test(c[0])).map((c) => ({ sym: c[0], qty: c[1], cost: c[2], staked: c[3], apy: c[4] }));
  return clean({ holdings });
}
