// Stripe, Gumroad, manual, and USDC on Base. Every other provider is the same stub.
import { ADAPTERS, verifyStripe } from '../store.js';
import { USDC_BASE, usdcUnits, verifyUsdcTx, railsOf } from '../alt-pay.js';
import { flagOn } from '../layer/commerce-flags.js';
import { ensureCommerce, appendEntry } from '../layer/commerce-ledger.js';
import { spendCredits } from '../layer/commerce-credits.js';

const off = (rail) => ({ ok: false, status: 'not enabled', rail });
export function stripeDynamicFields(env) {
  if (!flagOn(env, 'COMMERCE_RAILS')) return { enabled: false };
  return { enabled: true, omit: ['payment_method_types'] };
}

export function stubAdapter(id) {
  return { id, createPayment: async () => off(id), verifyWebhook: async () => off(id), refund: async () => off(id) };
}

const stripeAdapter = {
  id: 'stripe',
  async createPayment(ctx) {
    if (!stripeDynamicFields(ctx.env).enabled) return off('stripe');
    const items = ctx.items && ctx.items.length ? ctx.items : [{ id: 'order', name: 'Verse', cents: ctx.cents }];
    const f = new URLSearchParams({ mode: items.some((p) => p.every) ? 'subscription' : 'payment', success_url: (ctx.origin || '') + '/store/receipt/?session={CHECKOUT_SESSION_ID}', cancel_url: (ctx.origin || '') + '/store/', 'automatic_tax[enabled]': ctx.env && ctx.env.STRIPE_TAX === 'on' ? 'true' : 'false' });
    if (ctx.email) f.set('customer_email', String(ctx.email));
    f.set('metadata[items]', items.map((p) => p.id).join(','));
    f.set('metadata[rail]', 'stripe');
    if (ctx.method) f.set('metadata[method]', String(ctx.method).slice(0, 40));
    items.forEach((p, i) => {
      f.set('line_items[' + i + '][quantity]', String(Math.max(1, Math.floor(Number(p.qty) || 1))));
      f.set('line_items[' + i + '][price_data][currency]', 'usd');
      f.set('line_items[' + i + '][price_data][unit_amount]', String(items.length === 1 ? ctx.cents : p.cents));
      f.set('line_items[' + i + '][price_data][product_data][name]', p.name);
      if (p.every) f.set('line_items[' + i + '][price_data][recurring][interval]', p.every);
    });
    const r = await (ctx.fetchImpl || fetch)('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', headers: { authorization: 'Bearer ' + ctx.env.STRIPE_SECRET_KEY, 'content-type': 'application/x-www-form-urlencoded' }, body: f.toString() });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url || !/^https:\/\/checkout\.stripe\.com\//.test(j.url)) { console.warn('stripeAdapter createPayment failed', r.status, (j && j.error && j.error.message) || ''); return off('stripe'); }
    return { ok: true, status: 'redirect', rail: 'stripe', mode: 'stripe', url: j.url };
  },
  async verifyWebhook(ctx) {
    const ok = await verifyStripe(ctx.env && ctx.env.STRIPE_WEBHOOK_SECRET, ctx.header, ctx.body, ctx.now);
    return ok ? { ok: true, rail: 'stripe' } : off('stripe');
  },
  async refund(ctx) {
    if (!flagOn(ctx.env, 'COMMERCE_RAILS')) return off('stripe');
    const body = new URLSearchParams({ payment_intent: String(ctx.paymentIntent || '') });
    const r = await (ctx.fetchImpl || fetch)('https://api.stripe.com/v1/refunds', { method: 'POST', headers: { authorization: 'Bearer ' + ctx.env.STRIPE_SECRET_KEY, 'content-type': 'application/x-www-form-urlencoded' }, body });
    return { ok: !!r.ok, status: r.ok ? 'refunded' : 'not enabled', rail: 'stripe' };
  },
  supportsSavedMethod: true,
  async chargeSaved(ctx) {
    if (!flagOn(ctx.env, 'COMMERCE_SUBS_RENEW')) return off('stripe');
    if (!ctx.customer || !ctx.paymentMethod) return off('stripe');
    const body = new URLSearchParams({ amount: String(Math.round(ctx.cents || 0)), currency: 'usd', customer: String(ctx.customer), payment_method: String(ctx.paymentMethod), off_session: 'true', confirm: 'true' });
    const r = await (ctx.fetchImpl || fetch)('https://api.stripe.com/v1/payment_intents', { method: 'POST', headers: { authorization: 'Bearer ' + ctx.env.STRIPE_SECRET_KEY, 'content-type': 'application/x-www-form-urlencoded' }, body });
    const j = await r.json().catch(() => ({}));
    return r.ok && j.id ? { ok: true, status: 'paid', rail: 'stripe' } : off('stripe');
  },
};

const gumroadAdapter = {
  id: 'gumroad',
  async createPayment(ctx) {
    if (!flagOn(ctx.env, 'COMMERCE_RAILS')) return off('gumroad');
    const out = await ADAPTERS.gumroad.checkout(ctx.items || []);
    if (!out.urls || !out.urls.length) return off('gumroad');
    return { ok: true, status: 'redirect', rail: 'gumroad', mode: 'gumroad', urls: out.urls };
  },
  verifyWebhook: async () => off('gumroad'),
  refund: async () => off('gumroad'),
};

export function manualInstructions(method) {
  return 'Pay by ' + String(method || 'the method you chose') + '. The order stays awaiting payment until the owner marks it paid in the sales report. Nothing is charged automatically.';
}

const manualAdapter = {
  id: 'manual',
  async createPayment(ctx) {
    if (!flagOn(ctx.env, 'COMMERCE_RAILS')) return off('manual');
    const id = ctx.orderId || ('ord_' + crypto.randomUUID().replace(/-/g, ''));
    if (ctx.db) {
      await ensureCommerce(ctx.db);
      await ctx.db.prepare('INSERT OR IGNORE INTO commerce_orders (id, at, provider, ref, email_hash, items, cents, status, pi, country, card_country, card_fp, ip_hash, risk, experiment, variant, method, rail, tag) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(id, ctx.now || new Date().toISOString(), 'manual', 'manual:' + id, String(ctx.emailHash || ''), (ctx.items || []).map((p) => p.id).join(','), Math.round(ctx.cents || 0), 'awaiting', '', '', '', '', '', 0, '', '', String(ctx.method || ''), 'manual', '').run();
    }
    return { ok: true, status: 'awaiting', rail: 'manual', orderId: id, instructions: manualInstructions(ctx.method) };
  },
  verifyWebhook: async () => off('manual'),
  refund: async () => off('manual'),
};

const chainAdapter = {
  id: 'x402',
  async createPayment(ctx) {
    if (!flagOn(ctx.env, 'COMMERCE_RAILS')) return off('x402');
    const method = String(ctx.method || '');
    if (method !== 'x402' && method !== 'usdc' && method !== 'usdc-base') return { ...off('onchain'), reason: 'no verifier for this asset yet' };
    const to = (railsOf(ctx.env)['usdc-base'] || {}).address;
    if (!to) return off('x402');
    const id = ctx.orderId || 'ord_pending00000001';
    return { ok: true, status: 'awaiting', rail: 'x402', asset: USDC_BASE, network: 'base', amount: usdcUnits(ctx.cents, id).toString() };
  },
  async verifyWebhook(ctx) {
    if (!flagOn(ctx.env, 'COMMERCE_RAILS')) return off('x402');
    const to = (railsOf(ctx.env)['usdc-base'] || {}).address;
    if (!to) return off('x402');
    const v = await verifyUsdcTx(ctx.env, ctx.tx, to, BigInt(ctx.units || 0), ctx.fetchImpl);
    return v.ok ? { ok: true, rail: 'x402' } : { ok: false, status: 'not enabled', rail: 'x402', reason: v.reason };
  },
  refund: async () => off('x402'),
};

export async function markManualPaid(db, orderId) {
  if (!db || !/^ord_[A-Za-z0-9_-]{8,80}$/.test(String(orderId || ''))) return { ok: false };
  await ensureCommerce(db);
  const row = await db.prepare('SELECT id, cents, status, rail FROM commerce_orders WHERE id=?').bind(orderId).first();
  if (!row || row.status !== 'awaiting' || row.rail !== 'manual') return { ok: false };
  await db.prepare("UPDATE commerce_orders SET status='paid' WHERE id=? AND status='awaiting'").bind(orderId).run();
  await appendEntry(db, { kind: 'sale', debit: 'rail:manual', credit: 'revenue', cents: row.cents, order_id: orderId, ref: 'sale:manual:' + orderId, note: 'owner marked paid' });
  return { ok: true, status: 'paid' };
}

export function adapterFor(id) {
  if (id === 'stripe') return stripeAdapter;
  if (id === 'gumroad') return gumroadAdapter;
  if (id === 'manual') return manualAdapter;
  if (id === 'onchain' || id === 'x402') return chainAdapter;
  if (id === 'verse-credits') return { id: 'verse-credits', createPayment: (ctx) => spendCredits(ctx.db, ctx.env, ctx), verifyWebhook: async () => off('verse-credits'), refund: async () => off('verse-credits') };
  return stubAdapter(id);
}
