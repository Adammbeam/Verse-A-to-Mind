// Receipt page, invoice view, and the email flag that does not send.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { receiptToken, receiptHtml, queueReceiptEmail } from '../void-live-deploy/lib/layer/commerce-receipt.js';
import { ensureCommerce } from '../void-live-deploy/lib/layer/commerce-ledger.js';
import { onRequest } from '../void-live-deploy/functions/store/receipt/[id].js';

function mem() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => db.prepare(sql).run(...a), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) || null });
  return { prepare: (sql) => stmt(sql), raw: db };
}

test('the token does not match a guess and the page escapes item names', async () => {
  const key = 'receipt-key';
  const id = 'ord_abc12345';
  const token = await receiptToken(key, id);
  assert.equal(token.length, 32);
  assert.notEqual(token, await receiptToken('other', id));
  const html = receiptHtml({ id, items: '<img onerror=alert(1)>,plain', cents: 2500, status: 'paid' }, { invoice: true });
  assert.match(html, /<h1>Invoice<\/h1>/);
  assert.ok(html.includes('&lt;img onerror=alert(1)&gt;'));
  assert.ok(!html.includes('<img'));
  assert.match(html, /\$25\.00/);
  const plain = receiptHtml({ id, items: 'one-time-fix', cents: 100, status: 'paid' });
  assert.match(plain, /<h1>Receipt<\/h1>/);
});

test('the receipt route needs the token and renders the order', async () => {
  const db = mem();
  await ensureCommerce(db);
  const id = 'ord_route1234';
  db.raw.prepare('INSERT INTO commerce_orders (id, at, provider, ref, email_hash, items, cents, status, pi, country, card_country, card_fp, ip_hash, risk, experiment, variant, method, rail, tag) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, '2026-12-09T00:00:00Z', 'stripe', 'cs_1', '', 'one-time-fix', 2500, 'paid', '', '', '', '', '', 0, '', '', 'card', 'stripe', '');
  const env = { SALT: 'receipt-key', DB: db };
  const token = await receiptToken('receipt-key', id);
  const open = (t, view) => onRequest({ request: new Request('https://a-to-mind.com/store/receipt/' + id + '?t=' + t + (view ? '&view=invoice' : '')), env, params: { id } });
  assert.equal((await open('nope')).status, 404);
  const ok = await open(token);
  assert.equal(ok.status, 200);
  const html = await ok.text();
  assert.match(html, /one-time-fix/);
  assert.match(html, /\$25\.00/);
  assert.match(await (await open(token, true)).text(), /<h1>Invoice<\/h1>/);
});

test('email stays off and never sends', async () => {
  const db = mem();
  const env = { DB: db, COMMERCE_RECEIPT_EMAIL: 'off' };
  const held = await queueReceiptEmail(env, { orderId: 'ord_abc12345' });
  assert.deepEqual(held, { queued: false, sent: false, reason: 'off' });
  env.COMMERCE_RECEIPT_EMAIL = 'on';
  const queued = await queueReceiptEmail(env, { orderId: 'ord_abc12345' });
  assert.equal(queued.sent, false);
  assert.equal(queued.reason, 'no sender');
  assert.equal(db.raw.prepare("SELECT status FROM commerce_outbox").get().status, 'held');
});
