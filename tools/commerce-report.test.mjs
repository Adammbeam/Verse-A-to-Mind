// Owner sales report: product, day, week, month, refunds, treasury. Strangers get nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { reportOf } from '../void-live-deploy/lib/layer/commerce-report.js';
import { ensureCommerce, noteStripeEvent } from '../void-live-deploy/lib/layer/commerce-ledger.js';
import { onRequest } from '../void-live-deploy/functions/api/commerce/[[path]].js';

function mem() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => db.prepare(sql).run(...a), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) || null });
  return { prepare: (sql) => stmt(sql), raw: db };
}

test('revenue, refunds and the treasury come from the ledger', async () => {
  const db = mem();
  await noteStripeEvent(db, { type: 'checkout.session.completed' }, { id: 'cs_1', payment_status: 'paid', amount_total: 10000, payment_intent: 'pi_1', metadata: { items: 'one-time-fix' } }, {});
  await noteStripeEvent(db, { type: 'checkout.session.completed' }, { id: 'cs_2', payment_status: 'paid', amount_total: 4900, payment_intent: 'pi_2', metadata: { items: 'a,b' } }, {});
  await noteStripeEvent(db, { type: 'charge.refunded' }, { id: 'ch_2', payment_intent: 'pi_2', amount_refunded: 4900 }, {});
  const orders = db.raw.prepare('SELECT * FROM commerce_orders').all();
  const entries = db.raw.prepare('SELECT * FROM commerce_ledger').all();
  const r = reportOf(orders, entries);
  assert.equal(r.sales, 14900);
  assert.equal(r.refunds, 4900);
  assert.equal(r.net, 10000);
  assert.equal(r.by_product.find((p) => p.product === 'one-time-fix').cents, 10000);
  assert.equal(r.by_product.find((p) => p.product === 'bundle'), undefined);
  assert.equal(r.sales_by_day.length, 1);
  assert.equal(r.sales_by_week.length, 1);
  assert.equal(r.sales_by_month.length, 1);
  assert.equal(r.refunds_by_day[0].cents, 4900);
  assert.ok(r.treasury.find((a) => a.account === 'revenue').credit >= 14900);
  assert.equal(r.risks.length, 0);
});

test('the report and the customer list are owner-only', async () => {
  const db = mem();
  await ensureCommerce(db);
  await noteStripeEvent(db, { type: 'checkout.session.completed' }, { id: 'cs_9', payment_status: 'paid', amount_total: 1000, metadata: { items: 'one-time-fix' } }, { hash: async () => 'hash-one' });
  db.raw.prepare('UPDATE commerce_orders SET email_hash=?').run('hash-one');
  const env = { DB: db, READ_TOKEN: 'owner-test-token' };
  const call = (path, token) => onRequest({ request: new Request('https://a-to-mind.com/api/commerce/' + path, { headers: token ? { authorization: 'Bearer ' + token } : {} }), env, params: { path: [path] } });
  assert.equal((await call('report', '')).status, 403);
  const report = await call('report', 'owner-test-token');
  assert.equal(report.status, 200);
  const body = await report.json();
  assert.equal(body.sales, 1000);
  assert.equal(body.by_product[0].product, 'one-time-fix');
  const people = await (await call('customers', 'owner-test-token')).json();
  assert.equal(people.customers.length, 1);
  assert.equal(people.customers[0].email_hash, 'hash-one');
  assert.ok(!JSON.stringify(people).includes('@'));
});
