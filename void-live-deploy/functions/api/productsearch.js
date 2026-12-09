// GET /api/productsearch?q=... -> { ok, products }
// Searches the Verse product catalog for matches on name or slug.

import { getCatalog } from './catalog.js';
import { RETRY_DELAY_MS } from '../../lib/empty-state.js';

/** Products whose name or slug contains the query. An empty query matches none. Pure. */
export function matchingProducts(products, query) {
  const q = String(query || '').toLowerCase().trim();
  if (!q) return [];
  return (products || []).filter((p) => String(p && p.name || '').toLowerCase().includes(q) || String(p && p.slug || '').toLowerCase().includes(q));
}

/** Read the product catalog with one retry on transient failure. */
export async function getCatalogWithRetry(context, { get = getCatalog, delayMs = RETRY_DELAY_MS, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  try { return await get(context); }
  catch (_) {
    if (delayMs > 0) await sleep(delayMs);
    return get(context);
  }
}

export async function onRequestGet(context, opts = {}) {
  const query = new URL(context.request.url).searchParams.get('q');
  if (!String(query || '').trim()) {
    return new Response(JSON.stringify({ ok: true, products: [] }), { headers: { 'Content-Type': 'application/json' } });
  }
  try {
    const { products } = await getCatalogWithRetry(context, opts);
    return new Response(JSON.stringify({ ok: true, products: matchingProducts(products, query) }), { headers: { 'Content-Type': 'application/json' } });
  } catch (_) {
    return new Response(JSON.stringify({ ok: false, error: 'Could not load product search just now. Try again.' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  }
}
