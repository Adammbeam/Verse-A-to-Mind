// Verse Credits stay inside Verse. Cash-out and transfer are refused. The flag defaults off.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { addCredits, spendCredits, cashOut, transfer, agentPay, agentAccount, creditsRequest } from '../void-live-deploy/lib/layer/commerce-credits.js';
import { hostedButton, facilitator } from '../void-live-deploy/lib/rails/platform.js';
import { ensureCommerce, noteStripeEvent } from '../void-live-deploy/lib/layer/commerce-ledger.js';
import { receiptToken } from '../void-live-deploy/lib/layer/commerce-receipt.js';
import { onRequest as page } from '../void-live-deploy/functions/store/credits/index.js';
import { onRequest as api } from '../void-live-deploy/functions/api/commerce/[[path]].js';

function mem() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => db.prepare(sql).run(...a), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) || null });
  return { prepare: (sql) => stmt(sql), raw: db };
}

test('credits spend promo first and never cash out', async () => {
  const db = mem();
  const env = { COMMERCE_CREDITS: 'on' };
  assert.equal((await spendCredits(db, {}, { account: 'credits:buyer:h', cents: 100 })).status, 'not enabled');
  assert.deepEqual(cashOut(), { ok: false, error: 'closed loop', cashed: 0 });
  assert.equal(transfer().error, 'closed loop');
  assert.equal(hostedButton().status, 'not enabled');
  assert.equal(facilitator().status, 'not enabled');
  await addCredits(db, env, { account: 'credits:buyer:h', cents: 200, kind: 'credit_grant', ref: 'g1', tag: 'promo' });
  await addCredits(db, env, { account: 'credits:buyer:h', cents: 300, kind: 'credit_buy', ref: 'b1' });
  const spent = await spendCredits(db, env, { account: 'credits:buyer:h', cents: 250, orderId: 'ord_c1' });
  assert.equal(spent.status, 'paid');
  assert.equal(db.raw.prepare("SELECT tag FROM commerce_ledger WHERE kind='credit_spend'").get().tag, 'promo');
  assert.equal((await spendCredits(db, env, { account: 'credits:buyer:h', cents: 300 })).error, 'not enough credits');
  await addCredits(db, { COMMERCE_EARN: 'on' }, { account: agentAccount('agent1'), cents: 100, kind: 'credit_grant', ref: 'ag1', tag: 'promo' });
  assert.equal((await agentPay(db, env, { agentHash: 'agent1', cents: 100, orderId: 'ord_agent' })).status, 'paid');
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM commerce_ledger WHERE kind='credit_interest'").get().n, 0);
});

test('the balance page and the pay button stay off', async () => {
  const db = mem();
  await ensureCommerce(db);
  await noteStripeEvent(db, { type: 'checkout.session.completed' }, { id: 'cs_cr', payment_status: 'paid', amount_total: 500, metadata: { items: 'one-time-fix' } }, { hash: async () => 'hash1' });
  const id = db.raw.prepare('SELECT id FROM commerce_orders').get().id;
  db.raw.prepare('UPDATE commerce_orders SET email_hash=?').run('hash1');
  const env = { SALT: 'k', DB: db };
  const token = await receiptToken('k', id);
  const html = await (await page({ request: new Request('https://a-to-mind.com/store/credits/?order=' + id + '&t=' + token), env })).text();
  assert.match(html, /Pay with Verse/);
  assert.match(html, /does not cash out/);
  assert.match(html, /disabled/);
  const denied = await api({ request: new Request('https://a-to-mind.com/api/commerce/credits', { method: 'POST', body: JSON.stringify({ order: id, t: token, action: 'balance' }) }), env, params: { path: ['credits'] } });
  assert.equal(denied.status, 403);
  env.COMMERCE_CREDITS = 'on';
  await addCredits(db, env, { account: 'credits:buyer:hash1', cents: 500, kind: 'credit_buy', ref: 'buy1' });
  const bal = await creditsRequest(new Request('https://a-to-mind.com/api/commerce/credits', { method: 'POST', body: JSON.stringify({ order: id, t: token, action: 'balance' }) }), env);
  assert.equal(bal.body.total, 500);
  assert.equal(bal.body.cash_out, false);
});
