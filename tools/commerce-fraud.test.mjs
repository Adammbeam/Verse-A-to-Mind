// Risk is recorded and shown. A high score does not block the order.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { score, decision, scoreOrder } from '../void-live-deploy/lib/layer/commerce-fraud.js';
import { ensureCommerce, noteStripeEvent } from '../void-live-deploy/lib/layer/commerce-ledger.js';
import { reportOf } from '../void-live-deploy/lib/layer/commerce-report.js';
import { onRequest } from '../void-live-deploy/functions/api/store/[[path]].js';

function mem() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => db.prepare(sql).run(...a), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) || null });
  return { prepare: (sql) => stmt(sql), raw: db };
}

test('mismatch and velocity raise a score and never block', async () => {
  assert.equal(score({ country: 'US', cardCountry: 'BR' }), 30);
  assert.equal(decision(90).block, false);
  const db = mem();
  await ensureCommerce(db);
  const at = new Date().toISOString();
  for (let i = 0; i < 6; i++) db.raw.prepare('INSERT INTO commerce_orders (id, at, provider, ref, email_hash, items, cents, status, pi, country, card_country, card_fp, ip_hash, risk, experiment, variant, method, rail, tag) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('ord_v' + i, at, 'stripe', 'cs_v' + i, 'same-email', 'one-time-fix', 100, 'paid', '', 'US', 'US', 'fp1', 'ip1', 0, '', '', 'card', 'stripe', '');
  const out = await scoreOrder(db, { emailHash: 'same-email', ipHash: 'ip1', cardFp: 'fp1', country: 'US', cardCountry: 'BR' });
  assert.equal(out.block, false);
  assert.ok(out.score >= 55);
  await noteStripeEvent(db, { type: 'checkout.session.completed' }, { id: 'cs_risk', payment_status: 'paid', amount_total: 1000, metadata: { items: 'one-time-fix' }, customer_details: { address: { country: 'US' } }, payment_method_details: { card: { country: 'BR' } } }, { score: (info) => scoreOrder(db, info), ipHash: 'ip1', hash: async () => 'same-email' });
  const order = db.raw.prepare("SELECT risk, status FROM commerce_orders WHERE ref='cs_risk'").get();
  assert.equal(order.status, 'paid');
  assert.ok(order.risk >= 30);
  const report = reportOf(db.raw.prepare('SELECT * FROM commerce_orders').all(), []);
  assert.ok(report.risks.some((r) => r.risk >= 30 && r.block === false));
});

test('the webhook still answers ok when it records a score', async () => {
  const db = mem();
  const env = { SALT: 'k', STRIPE_WEBHOOK_SECRET: 'wh', DB: db };
  const body = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_fr', payment_status: 'paid', amount_total: 1500, payment_intent: 'pi_fr', metadata: { items: 'one-time-fix' }, customer_details: { address: { country: 'US' } }, payment_method_details: { card: { country: 'DE', fingerprint: 'fp_test' } } } } });
  const t = Math.floor(Date.now() / 1000);
  const sig = 't=' + t + ',v1=' + createHmac('sha256', 'wh').update(t + '.' + body).digest('hex');
  const res = await onRequest({ request: new Request('https://a-to-mind.com/api/store/webhook/stripe', { method: 'POST', body, headers: { 'stripe-signature': sig } }), env, params: { path: ['webhook', 'stripe'] } });
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(db.raw.prepare("SELECT status FROM store_orders WHERE ref='cs_fr'").get().status, 'paid');
  assert.ok(db.raw.prepare("SELECT risk FROM commerce_orders WHERE ref='cs_fr'").get().risk >= 30);
});
