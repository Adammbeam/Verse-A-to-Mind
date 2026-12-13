// "Shop this list" stores (owner, 2026-12-13: "feel like the store list should be huge and most used popular first").
// Each store opens its own search for a list item. Every URL below was opened for "milk" on 2026-12-13 and gave that store's
// search page (or its bot check in front of it), never a 404. tools/shop-stores.test.mjs checks the shapes and the ordering.
//
// Default order, with no taps yet: Numerator's US market share of consumer spending, top 15 retailers, latest 12 months ending
// 2026-09-30. CPG ranking (grocery + household, health & beauty, baby, pet):
//   https://datawrapper.dwcdn.net/wVvpb/3/
//   Walmart 20.8%, Costco 8.2%, Amazon + Whole Foods 8.1%, Kroger 6.7%, Sam's Club 3.6%, Albertsons 3.6%, Target 3.3%,
//   Publix 3.3%, Ahold Delhaize 3.1%, Aldi 2.3%, HEB 2.2%, Dollar General 2.1%, Trader Joe's 1.3%, Meijer 1.1%, 7-Eleven 1.0%.
//   Tracker: https://www.numerator.com/retail-market-share-tracking/
// Grocery ranking (food & beverage), top 5, same period: Walmart 20.3%, Costco 8.4%, Kroger 8.2%, Albertsons 4.5%, Publix 4.1%:
//   https://perishablenews.com/retailfoodservice/costco-overtakes-kroger-as-americas-no-2-grocery-retailer/
// Amazon and Whole Foods share one ranked row, so Amazon comes first there and Whole Foods right after it; Safeway is an
// Albertsons banner and follows Albertsons. Stores Numerator does not rank in its top 15 (Instacart, Walgreens, CVS, Wegmans)
// follow the ranked ones, without a share of their own.
const q = encodeURIComponent;
export const SHOPS = [
  ['walmart', 'Walmart', (s) => 'https://www.walmart.com/search?q=' + q(s)],
  ['costco', 'Costco', (s) => 'https://www.costco.com/s?keyword=' + q(s)],
  ['amazon', 'Amazon', (s) => 'https://www.amazon.com/s?k=' + q(s)],
  ['wholefoods', 'Whole Foods', (s) => 'https://www.wholefoodsmarket.com/grocery/search?k=' + q(s)],
  ['kroger', 'Kroger', (s) => 'https://www.kroger.com/search?query=' + q(s)],
  ['sams', "Sam's Club", (s) => 'https://www.samsclub.com/s/' + q(s)],
  ['albertsons', 'Albertsons', (s) => 'https://www.albertsons.com/shop/search-results.html?q=' + q(s)],
  ['safeway', 'Safeway', (s) => 'https://www.safeway.com/shop/search-results.html?q=' + q(s)],
  ['target', 'Target', (s) => 'https://www.target.com/s?searchTerm=' + q(s)],
  ['publix', 'Publix', (s) => 'https://www.publix.com/search?searchTerm=' + q(s)],
  ['aldi', 'Aldi', (s) => 'https://www.aldi.us/store/aldi/s?k=' + q(s)],
  ['heb', 'H-E-B', (s) => 'https://www.heb.com/search?q=' + q(s)],
  ['dollargeneral', 'Dollar General', (s) => 'https://www.dollargeneral.com/product-search?q=' + q(s)],
  ['traderjoes', "Trader Joe's", (s) => 'https://www.traderjoes.com/home/search?q=' + q(s)],
  ['meijer', 'Meijer', (s) => 'https://www.meijer.com/shopping/search/' + q(s)],
  ['instacart', 'Instacart', (s) => 'https://www.instacart.com/store/s?k=' + q(s)],
  ['walgreens', 'Walgreens', (s) => 'https://www.walgreens.com/search/results.jsp?Ntt=' + q(s)],
  ['cvs', 'CVS', (s) => 'https://www.cvs.com/search?searchTerm=' + q(s)],
  ['wegmans', 'Wegmans', (s) => 'https://www.wegmans.com/shop/search?query=' + q(s)],
];
export const TOP_CHIPS = 6; // chips shown before the "More" chip
const KEY = 'a2m.void.shop-taps.v1';
const keys = new Set(SHOPS.map((s) => s[0]));

/** a clean tap count map: only known stores, whole counts above 0. Pure. */
export function cleanTaps(t) {
  const out = {};
  if (t && typeof t === 'object' && !Array.isArray(t)) for (const [k, v] of Object.entries(t)) if (keys.has(k) && Number(v) > 0) out[k] = Math.min(1e6, Math.floor(Number(v)));
  return out;
}

/** this device's taps, joined with the taps kept on the stage's lists (those sync to the account when signed in). */
export function readTaps(things) {
  let local = {};
  try { local = cleanTaps(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) { local = {}; }
  const out = { ...local };
  for (const t of Object.values(things || {})) if (t && t.kind === 'list' && t.shopTaps) for (const [k, v] of Object.entries(cleanTaps(t.shopTaps))) out[k] = Math.max(out[k] || 0, v);
  return out;
}

/** one more tap on a store: kept on this device and on the list card (which syncs to the account). Returns the joined counts. */
export function tap(store, th, things) {
  if (!keys.has(store)) return readTaps(things);
  const all = readTaps(things);
  all[store] = (all[store] || 0) + 1;
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (_) {}
  if (th) th.shopTaps = { ...all };
  return all;
}

/** stores in order: the ones this person taps most first (ties keep the default order), then the rest by the default ranking. Pure. */
export function orderShops(taps, shops = SHOPS) {
  const t = cleanTaps(taps);
  return shops.map((s, i) => ({ s, i, n: t[s[0]] || 0 }))
    .sort((a, b) => (b.n - a.n) || (a.i - b.i))
    .map((x) => x.s);
}
