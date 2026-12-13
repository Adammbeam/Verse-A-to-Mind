// The new pay path. Live POST /api/store/checkout does not call this.
// Prices come from the catalog. A client amount is ignored. The rail flag defaults off.
import { productOf, STORE_PRODUCTS } from '../store.js';
import { flagOn } from '../layer/commerce-flags.js';
import { ensureCoupons } from '../layer/commerce-coupons.js';
import { createPayment } from './registry.js';
import { REGISTRY } from './payment-methods.js';
import { railFeeView, TREASURY_TABLE } from '../layer/rail-fees.js';

export async function startPay(request, env) {
  const body = await request.json().catch(() => ({}));
  const ids = [...new Set([].concat(body.items || []).filter((x) => typeof x === 'string'))].slice(0, 20);
  const items = ids.map(productOf).filter((p) => p && !p.soon && p.cents > 0);
  if (!items.length) return { status: 400, body: { ok: false, error: 'nothing to buy' } };
  const cents = items.reduce((s, p) => s + p.cents, 0);
  const region = /^[A-Z]{2}$/.test(String(body.region || '')) ? String(body.region) : '';
  const method = /^[a-z0-9-]{1,40}$/.test(String(body.method || '')) ? String(body.method) : '';
  let coupon = null;
  if (flagOn(env, 'COMMERCE_COUPONS') && env.DB && /^[A-Za-z0-9-]{3,24}$/.test(String(body.code || ''))) {
    await ensureCoupons(env.DB);
    coupon = await env.DB.prepare('SELECT * FROM commerce_coupons WHERE code=?').bind(String(body.code).toUpperCase()).first();
  }
  let reserveCents = null;
  if (env && env.DB) {
    try {
      await env.DB.prepare(TREASURY_TABLE).run();
      const got = await env.DB.prepare("SELECT kind, bucket, cents, data FROM void_treasury WHERE bucket='rail-fees'").all();
      reserveCents = railFeeView((got && got.results) || [], 0).reserve_cents;
    } catch (_) { reserveCents = null; }
  }
  const out = await createPayment(REGISTRY, { env, method, region, cents, items, products: STORE_PRODUCTS, coupon, origin: new URL(request.url).origin, fetchImpl: env.STRIPE_FETCH || fetch, db: env.DB, now: new Date().toISOString(), reserveCents });
  return { status: out.ok ? 200 : 403, body: out };
}
