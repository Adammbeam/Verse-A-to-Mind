// Agent catalog and the off-by-default shared payment token. No store, no Stripe.
// Run: node --test tools/agent-catalog.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agentCatalog, payTokenBody } from '../void-live-deploy/lib/agent-catalog.js';
import { onRequestGet as catalogGet } from '../void-live-deploy/functions/api/agent/catalog.js';
import { onRequestGet as tokenGet, onRequestPost as tokenPost } from '../void-live-deploy/functions/api/agent/pay-token.js';

test('the catalog lists products and dollar prices and does not check out', async () => {
  const products = agentCatalog({ review: { units: 50000, description: 'A closer read of one diff.' } });
  assert.deepEqual(products, [{ id: 'review', description: 'A closer read of one diff.', price: { amount: '0.05', currency: 'USD', per: 'call' } }]);
  const live = agentCatalog();
  assert.ok(live.some((p) => p.id === 'review' && p.price.amount === '0.05'));
  const res = await catalogGet();
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(body.products) && body.products.length > 0);
  assert.equal(JSON.stringify(body).includes('checkout'), false);
});

test('the shared payment token is not enabled unless the flag is exactly 1', async () => {
  assert.deepEqual(payTokenBody({}), { status: 503, body: { error: 'not enabled' } });
  assert.equal(payTokenBody({ AGENT_PAY_TOKENS: '0' }).status, 503);
  assert.equal(payTokenBody({ AGENT_PAY_TOKENS: '1' }).body.token, null);
  assert.equal(payTokenBody({ AGENT_PAY_TOKENS: '1' }).body.charge, false);
  for (const call of [tokenGet, tokenPost]) {
    const off = await call({ env: {} });
    assert.equal(off.status, 503);
    assert.equal((await off.json()).error, 'not enabled');
    const on = await call({ env: { AGENT_PAY_TOKENS: '1' } });
    assert.equal(on.status, 200);
    assert.equal((await on.json()).kind, 'shared_payment_token');
  }
  const page = readFileSync(new URL('../void-live-deploy/agentic-payments/index.html', import.meta.url), 'utf8');
  assert.match(page, /GET \/api\/agent\/catalog/);
  assert.match(page, /shared payment tokens stand in for the customer/i);
  assert.match(page, /AGENT_PAY_TOKENS/);
});
