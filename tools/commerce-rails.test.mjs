// The router falls back when a rail is unhealthy. Live checkout is unchanged and the new path stays off.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { REGISTRY } from '../void-live-deploy/lib/rails/payment-methods.js';
import { choose, createPayment, railHealth, methodsDoc } from '../void-live-deploy/lib/rails/registry.js';
import { markManualPaid, stripeDynamicFields, adapterFor } from '../void-live-deploy/lib/rails/adapters.js';
import { onRequest as store } from '../void-live-deploy/functions/api/store/[[path]].js';
import { onRequest as commerce } from '../void-live-deploy/functions/api/commerce/[[path]].js';
import { STORE_PRODUCTS } from '../void-live-deploy/lib/store.js';

const jsonFile = JSON.parse(readFileSync(new URL('../void-live-deploy/data/payment-methods.json', import.meta.url), 'utf8'));
const prod = [{ id: 'p', gumroad: 'item', cents: 1000, soon: false }];

function mem() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => db.prepare(sql).run(...a), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) || null });
  return { prepare: (sql) => stmt(sql), raw: db };
}

test('the json registry matches the module', () => {
  assert.deepEqual(jsonFile, REGISTRY);
  assert.ok(methodsDoc(REGISTRY).includes('| Visa |'));
  assert.ok(methodsDoc(REGISTRY).includes('Gumroad'));
});

test('a blank Stripe key falls back to Gumroad, the next healthy rail', () => {
  const priced = { method: 'visa', region: 'US', cents: 10000 };
  const down = choose(REGISTRY, priced, {}, prod);
  assert.equal(down.chosen.id, 'gumroad');
  assert.ok(down.rows.some((r) => r.id === 'stripe' && r.healthy === false && r.fee < down.chosen.fee));
  const up = choose(REGISTRY, priced, { STRIPE_SECRET_KEY: 'stripe-key', STRIPE_WEBHOOK_SECRET: 'stripe-hook' }, prod);
  assert.equal(up.chosen.id, 'stripe');
  assert.equal(choose(REGISTRY, { method: 'paypal', cents: 10000 }, { STRIPE_SECRET_KEY: 'stripe-key', STRIPE_WEBHOOK_SECRET: 'stripe-hook' }, prod).chosen, null);
  assert.equal(choose(REGISTRY, { method: 'upi', region: 'US', cents: 1000 }, {}, prod).error, 'not in region');
  assert.equal(choose(REGISTRY, { method: 'zelle', region: 'US', cents: 1000 }, {}, prod).chosen.id, 'manual');
});

test('status lists rail health and live checkout still uses Gumroad', async () => {
  const env = { SALT: 'k' };
  const status = await store({ request: new Request('https://a-to-mind.com/api/store/status'), env, params: { path: ['status'] } });
  const body = await status.json();
  assert.equal(body.provider, 'gumroad');
  assert.equal(body.stripe_keys, false);
  assert.equal(body.rails.find((r) => r.id === 'gumroad').healthy, true);
  assert.equal(body.rails.find((r) => r.id === 'stripe').healthy, false);
  assert.equal(body.rails.find((r) => r.id === 'lemonsqueezy').healthy, false);
  assert.equal(body.rails.find((r) => r.id === 'paddle').healthy, false);
  assert.ok(!JSON.stringify(body).includes('stripe-key'));
  const checkout = await store({ request: new Request('https://a-to-mind.com/api/store/checkout', { method: 'POST', body: JSON.stringify({ items: ['one-time-fix'], method: 'visa', coupon: 'FREE' }) }), env, params: { path: ['checkout'] } });
  const pay = await checkout.json();
  assert.equal(pay.mode, 'gumroad');
  assert.ok(Array.isArray(pay.urls) && pay.urls.length > 0);
  const src = readFileSync(new URL('../void-live-deploy/lib/store.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('stripeDynamicFields'));
  assert.equal(stripeDynamicFields({}).enabled, false);
});

test('the new pay path is off, and on it uses the healthy rail', async () => {
  const env = { SALT: 'k', DB: mem() };
  const call = (e) => commerce({ request: new Request('https://a-to-mind.com/api/commerce/pay', { method: 'POST', body: JSON.stringify({ items: ['one-time-fix'], method: 'visa', cents: 1 }) }), env: e, params: { path: ['pay'] } });
  assert.equal((await call(env)).status, 403);
  let fetched = 0;
  env.COMMERCE_RAILS = 'on';
  env.STRIPE_SECRET_KEY = 'stripe-key';
  env.STRIPE_WEBHOOK_SECRET = 'stripe-hook';
  env.STRIPE_FETCH = async (_u, init) => { fetched += 1; assert.ok(!String(init.body).includes('payment_method_types')); return Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_test_ok' }); };
  const on = await (await call(env)).json();
  assert.equal(on.rail, 'stripe');
  assert.equal(fetched, 1);
  assert.equal(on.url.startsWith('https://checkout.stripe.com/'), true);
  delete env.STRIPE_SECRET_KEY;
  delete env.STRIPE_WEBHOOK_SECRET;
  const fell = await (await call(env)).json();
  assert.equal(fell.rail, 'gumroad');
  assert.equal(fell.mode, 'gumroad');
  assert.ok(STORE_PRODUCTS.some((p) => p.id === 'one-time-fix' && p.gumroad));
});

test('manual pay waits, and a stub never charges', async () => {
  const db = mem();
  const env = { COMMERCE_RAILS: 'on', DB: db };
  const waiting = await createPayment(REGISTRY, { env, method: 'zelle', region: 'US', cents: 2000, items: [{ id: 'one-time-fix', name: 'Fix', cents: 2000 }], products: prod, db, now: '2026-12-09T00:00:00Z' });
  assert.equal(waiting.status, 'awaiting');
  assert.match(waiting.instructions, /awaiting payment/);
  assert.equal((await markManualPaid(db, waiting.orderId)).status, 'paid');
  const crypto = await createPayment(REGISTRY, { env, method: 'btc', cents: 2000, items: [], products: prod });
  assert.equal(crypto.status, 'not enabled');
  assert.equal(railHealth(REGISTRY, {}, prod).filter((r) => r.kind === 'stub').every((r) => r.healthy === false), true);
});

test('stripeAdapter sends item quantity, recurring interval, and logs errors', async () => {
  let captured = null;
  const okRes = await adapterFor('stripe').createPayment({
    env: { COMMERCE_RAILS: 'on', STRIPE_SECRET_KEY: 'sk_test' },
    origin: 'https://a-to-mind.com',
    email: 'buyer@example.com',
    cents: 1000,
    items: [{ id: 'code-review-pro', name: 'Pro', cents: 1000, every: 'month', qty: 2 }],
    fetchImpl: async (_u, init) => { captured = new URLSearchParams(init.body); return Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_sub' }); },
  });
  assert.equal(okRes.ok, true);
  assert.equal(captured.get('mode'), 'subscription');
  assert.equal(captured.get('customer_email'), 'buyer@example.com');
  assert.equal(captured.get('line_items[0][quantity]'), '2');
  assert.equal(captured.get('line_items[0][price_data][recurring][interval]'), 'month');

  const warns = [];
  const origWarn = console.warn;
  console.warn = (...a) => warns.push(a.join(' '));
  try {
    const failRes = await adapterFor('stripe').createPayment({
      env: { COMMERCE_RAILS: 'on', STRIPE_SECRET_KEY: 'sk_test' },
      origin: 'https://a-to-mind.com',
      cents: 1000,
      items: [{ id: 'one-time-fix', name: 'Fix', cents: 1000 }],
      fetchImpl: async () => Response.json({ error: { message: 'rate limited' } }, { status: 429 }),
    });
    assert.equal(failRes.ok, false);
    assert.ok(warns.some((w) => w.includes('stripeAdapter createPayment failed') && w.includes('429') && w.includes('rate limited')));
  } finally { console.warn = origWarn; }
});
