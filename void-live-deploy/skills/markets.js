/**
 * markets skill - Verse's crypto board: live prices and 7-day sparklines for the top coins, from Verse's own edge-cached
 * /api/markets (CoinGecko underneath, two-minute cache, no KV), and a read-only Bitcoin address lookup by public address
 * (mempool.space public API), and Ethereum or Solana addresses (PublicNode's keyless RPC). Read-only by design: no wallets held, no keys or seed phrases, no trades, no advice.
 * Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }. Single-coin asks ("bitcoin price") stay with crypto.js.
 */
import { fetchWithRetry, renderFailureCard } from '../lib/empty-state.js';

export const BTC_ADDR = /^(?:bc1[a-z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/;
// Ethereum and Solana public addresses (wishlist #15, lists run 23): read through PublicNode's keyless RPC (CORS open, no account), the same
// read-only stance as the Bitcoin lookup. An EVM address is 0x and 40 hex digits; a Solana address is 32 to 44 base58 characters.
export const ETH_ADDR = /^0x[0-9a-fA-F]{40}$/;
export const SOL_ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const CHAIN = {
  eth: { name: 'Ethereum', unit: 'ETH', rpc: ['https://ethereum-rpc.publicnode.com'], explorer: 'https://etherscan.io/address/' },
  sol: { name: 'Solana', unit: 'SOL', rpc: ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'], explorer: 'https://solscan.io/account/' },
};
/** which chain an address belongs to: the coin word named wins when the address fits it; otherwise the address's own shape (a
 *  Bitcoin-shaped one stays Bitcoin, as before). 'btc' | 'eth' | 'sol' | null. Pure. */
export function walletChain(addr, word = '') {
  const w = String(word || '').toLowerCase(), a = String(addr || '');
  if (/^(?:btc|bitcoin)$/.test(w)) return BTC_ADDR.test(a) ? 'btc' : null;
  if (/^(?:eth|ether|ethereum)$/.test(w)) return ETH_ADDR.test(a) ? 'eth' : null;
  if (/^(?:sol|solana)$/.test(w)) return SOL_ADDR.test(a) ? 'sol' : null;
  return BTC_ADDR.test(a) ? 'btc' : ETH_ADDR.test(a) ? 'eth' : SOL_ADDR.test(a) ? 'sol' : null;
}
/** a whole-unit amount from the chain's smallest unit (wei as a hex string, lamports as a number), up to 8 decimals, no float drift. Pure. */
export function unitsOf(chain, raw) {
  const big = chain === 'eth' ? BigInt(String(raw || '0x0')) : BigInt(Math.max(0, Math.floor(Number(raw) || 0)));
  const dec = chain === 'eth' ? 18 : 9, base = 10n ** BigInt(dec), whole = big / base, frac = (big % base).toString().padStart(dec, '0').slice(0, 8).replace(/0+$/, '');
  return whole.toLocaleString('en-US') + (frac ? '.' + frac : '');
}
/** the JSON-RPC body that reads one address's balance. Pure. */
export const balanceCall = (chain, addr) => ({ jsonrpc: '2.0', id: 1, method: chain === 'eth' ? 'eth_getBalance' : 'getBalance', params: chain === 'eth' ? [addr, 'latest'] : [addr] });
async function balanceOf(chain, addr, fetchFn = fetch) {
  for (const url of CHAIN[chain].rpc) {
    try {
      const j = await fetchWithRetry(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(balanceCall(chain, addr)) }, { fetchFn }).then((r) => { if (!r.ok) throw 0; return r.json(); }); // void-review: ok (a fallback, not a batch: the second public node is asked only when the first fails)
      const v = chain === 'eth' ? j && j.result : j && j.result && j.result.value;
      if (v != null) return unitsOf(chain, v);
    } catch (_) {}
  }
  return null;
}
export const SEED_WORDS = /\b(?:seed\s+phrase|private\s+key|recovery\s+phrase|mnemonic)\b/;
/** { board: true } | { addr } | { refuse } | null. Pure. */
export function marketsAsk(text) {
  const raw = String(text || '').trim(), t = raw.toLowerCase().replace(/[?!.]+$/, '').replace(/\s+/g, ' ');
  if (SEED_WORDS.test(t) && /\b(?:my|here|is|store|keep|save|import|enter)\b/.test(t)) return { refuse: true };
  const a = raw.replace(/[?!.]+$/, '').match(/^(?:(?:look\s*up|check|show|lookup)\s+)?(?:(btc|bitcoin|eth|ether|ethereum|sol|solana)\s+)?(?:wallet|address|balance(?:\s+of)?)\s+([a-zA-Z0-9]{26,64})$/i);
  if (a) { const w = walletChain(a[2], a[1]); if (w === 'btc') return { addr: a[2] }; if (w) return { addr: a[2], chain: w }; }
  if (/^(?:(?:show|open|give)\s+(?:me\s+)?)?(?:the\s+|a\s+)?(?:crypto(?:currency)?|coin|crypto\s+market|markets?)\s*(?:prices?|board|card|chart|charts|tracker|ticker|dashboard)?$/.test(t) && /crypto|coin|market/.test(t)) return { board: true };
  if (/^(?:how\s+(?:is|are)\s+(?:crypto|the\s+crypto\s+market)\s+(?:doing\s+)?(?:today)?|top\s+(?:crypto|coins|cryptocurrencies))$/.test(t)) return { board: true };
  return null;
}
// everyday US prices, from the Bureau of Labor Statistics' monthly average prices (keyless public API, CORS open; exam prices,
// lists run 12: "how much is a gallon of milk" fell to an article). Each row: words that name it, BLS series, what one unit is.
export const GROCERIES = [
  [/\b(?:whole\s+)?milk\b/, 'APU0000709112', 'Milk, whole', 'a gallon'],
  [/\beggs?\b/, 'APU0000708111', 'Eggs, grade A large', 'a dozen'],
  [/\b(?:gas(?:oline)?|petrol)\b/, 'APU000074714', 'Gasoline, regular', 'a gallon'],
  [/\bground\s+beef\b|\bhamburger\s+meat\b/, 'APU0000703112', 'Ground beef, 100% beef', 'a pound'],
  [/\b(?:white\s+)?bread\b|\bloaf\b/, 'APU0000702111', 'Bread, white', 'a pound'],
  [/\bcoffee\b/, 'APU0000717311', 'Coffee, ground roast', 'a pound'],
  [/\bbananas?\b/, 'APU0000711211', 'Bananas', 'a pound'],
  [/\b(?:whole\s+)?chicken\b/, 'APU0000706111', 'Chicken, whole', 'a pound'],
  [/\belectricity\b|\bkwh\b|\bkilowatt[\s-]?hour\b/, 'APU000072610', 'Electricity', 'a kilowatt-hour'],
];
/** { grocery: row } for "how much is a gallon of milk", "price of a dozen eggs", "average cost of gas". Pure. */
export function groceryAsk(text) {
  const t = String(text || '').toLowerCase().trim().replace(/[?!.]+$/, '').replace(/\s+/g, ' ');
  const m = t.match(/^(?:how\s+much\s+(?:is|are|does|do|for)|what(?:'s|\s+is|\s+are)?\s+(?:the\s+)?(?:average\s+|current\s+|usual\s+)?(?:price|cost)\s+(?:of|for)|(?:the\s+)?(?:average\s+|current\s+)?(?:price|cost)\s+(?:of|for))\s+(?:an?\s+|the\s+|one\s+)?(?:(?:gallon|dozen|pound|lb|loaf|carton|kilowatt[\s-]?hour|kwh)\s+(?:of\s+)?)?([a-z ]{2,30}?)(?:\s+(?:cost|costs|go\s+for|now|today|right\s+now|in\s+the\s+us|in\s+america|per\s+\w+))*$/);
  if (!m || m[1].split(' ').length > 3) return null;
  const row = GROCERIES.find(([re]) => re.test(m[1]));
  return row ? { grocery: row } : null;
}
// a bare "price" / "prices" / "how much" names no thing; the card asks which kind, with one tap per kind (exam prices,
// lists run 13: the bare ask fell through to the home page and failed answered, fast and rival)
export const WHICH_PRICE = /^(?:the\s+|a\s+)?(?:price|cost|costs|how\s+much|price\s+check|price\s+of)$/; // "prices" and "pricing" stay Verse's own price list (skills/services.js, the store)
export const PRICE_KINDS = [
  ['a coin', 'bitcoin price'],
  ['a currency', '100 usd in eur'],
  ['groceries or gas', 'how much is a gallon of milk'],
  ['a stock', 'apple stock price'],
  ['the crypto board', 'crypto prices'],
  ['what Verse sells', 'prices'],
];
/** { which: true } for a price ask that names nothing. Pure. */
export function whichPriceAsk(text) {
  const t = String(text || '').toLowerCase().trim().replace(/[?!.]+$/, '').replace(/\s+/g, ' ');
  return WHICH_PRICE.test(t) ? { which: true } : null;
}
export const DEFAULT_IDS = 'bitcoin,ethereum,solana,ripple,dogecoin,cardano,litecoin,binancecoin';
/** CoinGecko's row cut to what the card needs (the same cut as functions/api/markets.js slim). Pure. */
export function slimRow(row) {
  const sp = (row && row.sparkline_in_7d && row.sparkline_in_7d.price) || [], step = Math.max(1, Math.ceil(sp.length / 56));
  return { id: row.id, symbol: String(row.symbol || '').toUpperCase(), name: row.name, price: row.current_price, change24h: row.price_change_percentage_24h, spark: sp.filter((_, i) => i % step === 0) };
}
/** an SVG polyline path for a sparkline in a w×h box. Pure. */
export function sparkPath(vals, w = 120, h = 32) {
  const v = (vals || []).filter(Number.isFinite); if (v.length < 2) return '';
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  return v.map((x, i) => (i ? 'L' : 'M') + (i * w / (v.length - 1)).toFixed(1) + ' ' + (h - (x - lo) / span * (h - 2) - 1).toFixed(1)).join(' ');
}
const money = (v) => v == null ? '–' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: v < 1 ? 5 : 2 }).format(v);
async function run(text, api) {
  const { showPage, esc } = api; const q = marketsAsk(text) || groceryAsk(text) || whichPriceAsk(text);
  if (!q) return 'none';
  if (q.which) {
    showPage((p) => { p.innerHTML = '<h2>Price of which thing?</h2><p>A price can mean several things. Which one do you mean?</p><ul>'
      + PRICE_KINDS.map(([k, ask]) => '<li><a href="#" data-ask="' + esc(ask) + '"><b>' + esc(k) + '</b></a> <span style="color:#9a9a9a">e.g. ' + esc(ask) + '</span></li>').join('')
      + '</ul><p class="g-sub">Or type the thing: "price of a dozen eggs", "50 gbp to usd", "ethereum price".</p>'; });
    return 'markets';
  }
  if (q.grocery) {
    const [, id, label, unit] = q.grocery;
    const el = showPage((p) => { p.innerHTML = '<h2>' + esc(label) + '</h2><p class="g-sub">looking up…</p>'; }) || document.querySelector('.vpage');
    const retry = () => run(text, api);
    try {
      const j = await fetchWithRetry('https://api.bls.gov/publicAPI/v1/timeseries/data/' + id, undefined, { fetchFn: api.fetch || fetch }).then((r) => { if (!r.ok) throw 0; return r.json(); });
      const d = (((j.Results || {}).series || [])[0] || {}).data || [], now = d[0], ago = d.find((x) => now && x.period === now.period && +x.year === +now.year - 1);
      if (!now || !(+now.value > 0)) throw 0;
      const ch = ago ? (now.value / ago.value - 1) * 100 : null;
      el.innerHTML = '<h2>' + esc(label) + '</h2><div style="font-size:40px;font-weight:300">' + esc(money(+now.value)) + '</div><p>US average for ' + esc(unit) + ', ' + esc(now.periodName + ' ' + now.year)
        + (ch == null ? '' : ' · ' + (ch >= 0 ? 'up ' : 'down ') + Math.abs(ch).toFixed(1) + '% from a year before') + '. Prices in your store vary by city and brand.</p>'
        + '<div class="src">Source: <a href="https://data.bls.gov/timeseries/' + esc(id) + '" target="_blank" rel="noopener">US Bureau of Labor Statistics, average prices</a></div>';
    } catch (_) { renderFailureCard(el, { title: label, what: 'the price service', esc, onRetry: retry }); }
    return 'markets';
  }
  if (q.refuse) { showPage((el) => { el.innerHTML = '<h2>Keep that to yourself</h2><p>Never type a seed phrase or private key into any site, Verse included. Verse only reads public prices and public addresses; it never holds keys or funds.</p>'; }); return 'markets'; }
  if (q.addr && q.chain) {
    const c = CHAIN[q.chain], title = c.name + ' address';
    const el = showPage((p) => { p.innerHTML = '<h2>' + esc(title) + '</h2><p class="g-sub">looking up…</p>'; }) || document.querySelector('.vpage');
    const amt = await balanceOf(q.chain, q.addr, api.fetch || fetch);
    if (amt == null) { renderFailureCard(el, { title, what: 'the lookup service', esc, onRetry: () => run(text, api) }); return 'markets'; }
    el.innerHTML = '<h2>' + esc(title) + '</h2><p style="word-break:break-all;font-size:12px">' + esc(q.addr) + '</p><div style="font-size:40px;font-weight:300">' + esc(amt) + ' ' + c.unit + '</div><p class="g-sub">the native ' + c.unit + ' balance only; tokens are on the explorer</p><div class="src">Source: <a href="https://www.publicnode.com/" target="_blank" rel="noopener">PublicNode</a> public RPC · <a href="' + esc(c.explorer + q.addr) + '" target="_blank" rel="noopener">open on ' + (q.chain === 'eth' ? 'Etherscan' : 'Solscan') + '</a> · public data, read-only · not advice</div>';
    return 'markets';
  }
  if (q.addr) {
    const el = showPage((p) => { p.innerHTML = '<h2>Bitcoin address</h2><p class="g-sub">looking up…</p>'; }) || document.querySelector('.vpage');
    try {
      const j = await fetchWithRetry('https://mempool.space/api/address/' + q.addr, undefined, { fetchFn: api.fetch || fetch }).then((r) => { if (!r.ok) throw 0; return r.json(); });
      const c = j.chain_stats || {}, sats = (c.funded_txo_sum || 0) - (c.spent_txo_sum || 0);
      el.innerHTML = '<h2>Bitcoin address</h2><p style="word-break:break-all;font-size:12px">' + esc(q.addr) + '</p><div style="font-size:40px;font-weight:300">' + (sats / 1e8).toLocaleString('en-US', { maximumFractionDigits: 8 }) + ' BTC</div><p>' + (c.tx_count || 0) + ' confirmed transactions</p><div class="src">Source: <a href="https://mempool.space/address/' + esc(q.addr) + '" target="_blank" rel="noopener">mempool.space</a> · public data, read-only · not advice</div>';
    } catch (_) { renderFailureCard(el, { title: 'Bitcoin address', what: 'the lookup service', esc, onRetry: () => run(text, api) }); }
    return 'markets';
  }
  showPage((p) => { p.className += ' markets-card'; p.innerHTML = '<h2>Crypto</h2><p class="g-sub">loading prices…</p>'; });
  const el = document.querySelector('.vpage.markets-card') || document.querySelector('.vpage');
  try {
    const fn = api.fetch || fetch;
    let j = await fetchWithRetry('/api/markets', undefined, { fetchFn: fn }).then((r) => r.json()).catch(() => null);
    // CoinGecko refuses some calls from Cloudflare's network (live 2026-10-21: /api/markets got nothing); then the page asks
    // CoinGecko's same keyless public API itself, from the visitor's own connection (CORS is open), and slims it the same way
    if (!j || !j.ok || !j.coins || !j.coins.length) j = await fetchWithRetry('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=' + DEFAULT_IDS + '&sparkline=true&price_change_percentage=24h', undefined, { fetchFn: fn }).then((r) => r.json()).then((rows) => ({ ok: Array.isArray(rows), coins: (Array.isArray(rows) ? rows : []).map(slimRow) }));
    if (!j.ok || !j.coins.length) throw 0;
    el.innerHTML = '<h2>Crypto</h2><div class="mk-rows">' + j.coins.map((c) => { const up = (c.change24h || 0) >= 0, col = up ? '#7fd6a0' : '#ff8a8a';
      return '<div class="mk-row" style="display:flex;align-items:center;gap:10px;margin:6px 0"><span style="width:52px;font-weight:600">' + esc(c.symbol) + '</span><span style="flex:1">' + esc(money(c.price)) + '</span>'
        + '<svg width="120" height="32" viewBox="0 0 120 32" aria-hidden="true"><path d="' + sparkPath(c.spark) + '" fill="none" stroke="' + col + '" stroke-width="1.5"/></svg>'
        + '<span style="width:64px;text-align:right;color:' + col + '">' + (c.change24h == null ? '' : (up ? '+' : '') + c.change24h.toFixed(2) + '%') + '</span></div>'; }).join('')
      + '</div><p class="g-sub" style="font-size:12px">7-day lines · 24-hour change · ask "bitcoin wallet &lt;address&gt;", "ethereum wallet 0x…" or "solana wallet &lt;address&gt;" to read a public address</p><div class="src">Source: <a href="https://www.coingecko.com/" target="_blank" rel="noopener">CoinGecko</a> · refreshed every 2 minutes · read-only · not financial advice</div>';
  } catch (_) { renderFailureCard(el, { title: 'Crypto', what: 'the price service', esc, onRetry: () => run(text, api) }); }
  return 'markets';
}
export default {
  name: 'markets',
  examples: ['crypto prices', 'crypto board', 'crypto card', 'top coins', 'bitcoin wallet bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh', 'ethereum wallet 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045', 'solana wallet vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg', 'here is my seed phrase', 'how much is a gallon of milk', 'price of a dozen eggs', 'price'],
  nearMisses: ['bitcoin price', 'stock market', 'what is crypto', 'price of ethereum in euros'],
  match(lower, text) { return !!(marketsAsk(text || lower) || groceryAsk(text || lower) || whichPriceAsk(text || lower)); },
  run,
};
