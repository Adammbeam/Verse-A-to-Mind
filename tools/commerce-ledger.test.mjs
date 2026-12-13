// Ledger and orders recorded from Stripe events. The webhook answer stays { ok: true }.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { noteStripeEvent, customersOf, balancesOf, cardFeeEstimate, ensureCommerce } from '../void-live-deploy/lib/layer/commerce-ledger.js';
import { flagState } from '../void-live-deploy/lib/layer/commerce-flags.js';
import { onRequest } from '../void-live-deploy/functions/api/store/[[path]].js';

function mem() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => db.prepare(sql).run(...a), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) || null });
  return { prepare: (sql) => stmt(sql), raw: db };
}

test('flags default off', () => {
  const s = flagState({});
  assert.ok(Object.values(s).every((v) => v === false));
  assert.equal(flagState({ COMMERCE_RAILS: 'on' }).COMMERCE_RAILS, true);
  assert.equal(flagState({ COMMERCE_RAILS: 'yes' }).COMMERCE_RAILS, false);
});

test('a paid session posts a sale and a fee estimate, once', async () => {
  const db = mem();
  const ev = { type: 'checkout.session.completed', data: { object: {} } };
  const o = { id: 'cs_test_1', payment_status: 'paid', amount_total: 10000, payment_intent: 'pi_1', metadata: { items: 'one-time-fix' }, customer_details: { address: { country: 'US' } } };
  const a = await noteStripeEvent(db, ev, o, {});
  const b = await noteStripeEvent(db, ev, o, {});
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  const entries = db.raw.prepare('SELECT kind, debit, credit, cents, ref FROM commerce_ledger ORDER BY kind').all();
  assert.equal(entries.filter((e) => e.kind === 'sale' || e.kind === 'fee').length, 2);
  const sale = entries.find((e) => e.kind === 'sale');
  const fee = entries.find((e) => e.kind === 'fee');
  assert.equal(sale.cents, 10000);
  assert.equal(sale.debit, 'rail:stripe');
  assert.equal(sale.credit, 'revenue');
  assert.equal(fee.cents, cardFeeEstimate(10000));
  assert.equal(fee.note ? true : db.raw.prepare('SELECT note FROM commerce_ledger WHERE kind=?').get('fee').note.includes('estimate'), true);
  const order = db.raw.prepare('SELECT * FROM commerce_orders').get();
  assert.equal(order.status, 'paid');
  assert.equal(order.items, 'one-time-fix');
  assert.equal(order.country, 'US');
  assert.equal(order.cents, 10000);
  const nets = balancesOf(db.raw.prepare('SELECT * FROM commerce_ledger').all());
  assert.equal(nets.find((n) => n.account === 'rail:stripe').net, 10000 - fee.cents);
});

test('a refund reverses the order and posts one refund row', async () => {
  const db = mem();
  await noteStripeEvent(db, { type: 'checkout.session.completed' }, { id: 'cs_r', payment_status: 'paid', amount_total: 2500, payment_intent: 'pi_r', metadata: { items: 'one-time-fix' } }, {});
  await noteStripeEvent(db, { type: 'charge.refunded' }, { id: 'ch_r', payment_intent: 'pi_r', amount_refunded: 2500 }, {});
  await noteStripeEvent(db, { type: 'charge.refunded' }, { id: 'ch_r', payment_intent: 'pi_r', amount_refunded: 2500 }, {});
  assert.equal(db.raw.prepare('SELECT status FROM commerce_orders').get().status, 'refunded');
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM commerce_ledger WHERE kind='refund'").get().n, 1);
});

test('customers are derived from orders and never store an email', async () => {
  const db = mem();
  await ensureCommerce(db);
  const hash = async (v) => 'h:' + v.length;
  await noteStripeEvent(db, { type: 'checkout.session.completed' }, { id: 'cs_a', payment_status: 'paid', amount_total: 1000, metadata: { items: 'a' }, customer_email: 'buyer-one' }, { hash });
  await noteStripeEvent(db, { type: 'checkout.session.completed' }, { id: 'cs_b', payment_status: 'paid', amount_total: 2000, metadata: { items: 'b' }, customer_email: 'buyer-one' }, { hash });
  const orders = db.raw.prepare('SELECT * FROM commerce_orders').all();
  const people = customersOf(orders);
  assert.equal(people.length, 1);
  assert.equal(people[0].orders, 2);
  assert.equal(people[0].cents, 3000);
  assert.ok(!JSON.stringify(orders).includes('@'));
  assert.ok(!JSON.stringify(orders).includes('buyer-one'));
});

test('the live webhook answer is unchanged and the ledger still records', async () => {
  const db = mem();
  db.raw.exec('CREATE TABLE store_credits (ref TEXT PRIMARY KEY, order_id TEXT, cents INTEGER, provider TEXT, at TEXT)');
  const env = { SALT: 'k', STRIPE_WEBHOOK_SECRET: 'wh', DB: db };
  const body = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_live_1', payment_status: 'paid', amount_total: 2500, payment_intent: 'pi_live', metadata: { items: 'one-time-fix' } } } });
  const t = Math.floor(Date.now() / 1000);
  const sig = 't=' + t + ',v1=' + createHmac('sha256', 'wh').update(t + '.' + body).digest('hex');
  const call = () => onRequest({ request: new Request('https://a-to-mind.com/api/store/webhook/stripe', { method: 'POST', body, headers: { 'stripe-signature': sig } }), env, params: { path: ['webhook', 'stripe'] } });
  const first = await call();
  const second = await call();
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), { ok: true });
  assert.deepEqual(await second.json(), { ok: true });
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM commerce_ledger WHERE kind='sale'").get().n, 1);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM store_orders').get().n, 1);
});

test('a payout is a ledger row and a bad event records nothing', async () => {
  const db = mem();
  await noteStripeEvent(db, { type: 'payout.paid' }, { id: 'po_1', amount: 5000 }, {});
  await noteStripeEvent(db, { type: 'customer.created' }, { id: 'cus_1' }, {});
  const kinds = db.raw.prepare('SELECT kind, cents, debit, credit FROM commerce_ledger').all();
  assert.equal(kinds.length, 1);
  assert.equal(kinds[0].kind, 'payout');
  assert.equal(kinds[0].debit, 'bank');
  assert.equal(kinds[0].credit, 'rail:stripe');
});

test('webhook/stripe settles async_payment_succeeded orders and upgrades, ignores unpaid completed', async () => {
  const db = mem();
  db.raw.exec('CREATE TABLE store_credits (ref TEXT PRIMARY KEY, order_id TEXT, cents INTEGER, provider TEXT, at TEXT)');
  const env = { SALT: 'k', STRIPE_WEBHOOK_SECRET: 'wh', DB: db };
  const postHook = (payload) => {
    const body = JSON.stringify(payload);
    const t = Math.floor(Date.now() / 1000);
    const sig = 't=' + t + ',v1=' + createHmac('sha256', 'wh').update(t + '.' + body).digest('hex');
    return onRequest({ request: new Request('https://a-to-mind.com/api/store/webhook/stripe', { method: 'POST', body, headers: { 'stripe-signature': sig } }), env, params: { path: ['webhook', 'stripe'] } });
  };

  const unpaid = await postHook({ type: 'checkout.session.completed', data: { object: { id: 'cs_unpaid', payment_status: 'unpaid', amount_total: 2500, payment_intent: 'pi_u', metadata: { items: 'one-time-fix' } } } });
  assert.equal(unpaid.status, 200);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM store_orders').get().n, 0);

  const asyncPaid = await postHook({ type: 'checkout.session.async_payment_succeeded', data: { object: { id: 'cs_async_1', payment_status: 'paid', amount_total: 2500, payment_intent: 'pi_a1', customer_email: 'a@example.com', metadata: { items: 'one-time-fix' } } } });
  assert.equal(asyncPaid.status, 200);
  const baseOrder = db.raw.prepare('SELECT id, status, cents FROM store_orders WHERE ref=?').get('cs_async_1');
  assert.equal(baseOrder.status, 'paid');
  assert.equal(baseOrder.cents, 2500);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM commerce_ledger WHERE kind='sale'").get().n, 1);

  const asyncUpgrade = await postHook({ type: 'checkout.session.async_payment_succeeded', data: { object: { id: 'cs_async_up', payment_status: 'paid', amount_total: 500, payment_intent: 'pi_a2', metadata: { items: 'one-time-fix', upgrade: baseOrder.id } } } });
  assert.equal(asyncUpgrade.status, 200);
  assert.deepEqual(await asyncUpgrade.json(), { ok: true, credited: true });
  assert.equal(db.raw.prepare('SELECT cents FROM store_credits WHERE ref=?').get('cs_async_up').cents, 500);
});
