// Rail fees are booked on Verse's existing treasury. No payout, and the old split ignores the new line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { noteStripeEvent } from '../void-live-deploy/lib/layer/commerce-ledger.js';
import { planRailFee, pickForReserve, railFeeView } from '../void-live-deploy/lib/layer/rail-fees.js';
import { balances } from '../void-live-deploy/lib/treasury.js';
import { reportOf } from '../void-live-deploy/lib/layer/commerce-report.js';

function mem() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => db.prepare(sql).run(...a), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) || null });
  return { prepare: (sql) => stmt(sql), raw: db };
}

test('a sale sets aside the registry fee plus a buffer on the rail-fees line', async () => {
  const db = mem();
  const plan = planRailFee(10000, 'stripe', {});
  assert.equal(plan.fee, 320);
  assert.equal(plan.reserve, 330);
  assert.equal(planRailFee(10000, 'stripe', { COMMERCE_FEE_BUFFER_CENTS: 25 }).reserve, 345);
  await noteStripeEvent(db, { type: 'checkout.session.completed' }, { id: 'cs_fee', payment_status: 'paid', amount_total: 10000, payment_intent: 'pi_fee', metadata: { items: 'one-time-fix' } }, {});
  await noteStripeEvent(db, { type: 'checkout.session.completed' }, { id: 'cs_fee', payment_status: 'paid', amount_total: 10000, payment_intent: 'pi_fee', metadata: { items: 'one-time-fix' } }, {});
  const rows = db.raw.prepare("SELECT kind, bucket, cents, status, data FROM void_treasury WHERE bucket='rail-fees'").all();
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.status === 'booked'));
  const view = railFeeView(rows, 10000);
  assert.equal(view.fees_cents, 320);
  assert.equal(view.reserve_cents, 10);
  assert.equal(view.by_rail[0].rail, 'stripe');
  assert.equal(view.fee_pct, 3.2);
  const orders = db.raw.prepare('SELECT * FROM commerce_orders').all();
  const entries = db.raw.prepare('SELECT * FROM commerce_ledger').all();
  const report = reportOf(orders, entries, rows);
  assert.equal(report.rail_fees.reserve_cents, 10);
  assert.equal(report.rail_fees.fee_pct, 3.2);
  assert.equal(balances(rows).pots.reserve, 0, 'the existing treasury split does not take this line');
  assert.equal(balances([{ kind: 'alloc', bucket: 'reserve', cents: 100 }]).pots.reserve, 100);
});

test('a short reserve prefers the cheaper healthy rail and still makes the sale', () => {
  const usable = [
    { id: 'manual', kind: 'manual', healthy: true, fee: 0 },
    { id: 'stripe', kind: 'adapter', healthy: true, fee: 320 },
  ];
  assert.equal(pickForReserve(usable, null).chosen.id, 'stripe');
  assert.equal(pickForReserve(usable, 10000).tight, false);
  const low = pickForReserve(usable, 50);
  assert.equal(low.tight, true);
  assert.equal(low.chosen.id, 'manual');
  assert.equal(pickForReserve(usable, 0).chosen.fee, 0);
});
