// Coupons and price experiments stay off, and the live checkout does not apply them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { applyCoupon, priceForRail, assignPrice, saveCoupon, stampExperiment } from '../void-live-deploy/lib/layer/commerce-coupons.js';
import { noteStripeEvent } from '../void-live-deploy/lib/layer/commerce-ledger.js';

function mem() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => db.prepare(sql).run(...a), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) || null });
  return { prepare: (sql) => stmt(sql), raw: db };
}

test('percent and fixed coupons, expiry and max uses', () => {
  assert.equal(applyCoupon({ kind: 'percent', amount: 25, uses: 0, max_uses: 2 }, 10000, '2026-12-01').cents, 7500);
  assert.equal(applyCoupon({ kind: 'fixed', amount: 500, uses: 0 }, 10000, '2026-12-01').cents, 9500);
  assert.equal(applyCoupon({ kind: 'percent', amount: 10, expires: '2026-01-01', uses: 0 }, 10000, '2026-12-09').reason, 'expired');
  assert.equal(applyCoupon({ kind: 'percent', amount: 10, uses: 3, max_uses: 3 }, 10000, '2026-12-09').reason, 'used up');
  assert.equal(priceForRail({}, { kind: 'percent', amount: 50 }, 10000, '2026-12-09').reason, 'off');
  assert.equal(priceForRail({ COMMERCE_COUPONS: 'on' }, { kind: 'percent', amount: 50 }, 10000, '2026-12-09').cents, 5000);
});

test('an experiment is stable per buyer and off by default', async () => {
  const arms = [{ id: 'a', cents: 1000 }, { id: 'b', cents: 1200 }];
  assert.equal(assignPrice({}, 'buyer-hash', arms).on, false);
  const on = { COMMERCE_PRICES: 'on' };
  const one = assignPrice(on, 'buyer-hash', arms);
  assert.deepEqual(assignPrice(on, 'buyer-hash', arms), one);
  const db = mem();
  await noteStripeEvent(db, { type: 'checkout.session.completed' }, { id: 'cs_c', payment_status: 'paid', amount_total: 1000, metadata: { items: 'one-time-fix' } }, {});
  const id = db.raw.prepare('SELECT id FROM commerce_orders').get().id;
  assert.equal((await stampExperiment(db, {}, id, one)).reason, 'off');
  assert.equal((await stampExperiment(db, on, id, one)).ok, true);
  assert.equal(db.raw.prepare('SELECT variant FROM commerce_orders').get().variant, one.variant);
  assert.equal((await saveCoupon(db, { code: 'save10', kind: 'percent', amount: 10, max_uses: 5 })).ok, true);
});

test('live checkout does not know about coupons', () => {
  const src = readFileSync(new URL('../void-live-deploy/functions/api/store/[[path]].js', import.meta.url), 'utf8');
  const checkout = src.slice(src.indexOf("path === 'checkout'"), src.indexOf("path === 'webhook/stripe'"));
  assert.ok(!checkout.includes('commerce-coupons'));
  assert.ok(!checkout.includes('COMMERCE_COUPONS'));
  assert.ok(!checkout.includes('COMMERCE_PRICES'));
});
