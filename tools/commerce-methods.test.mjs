// The worldwide method registry and the doc generated from it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REGISTRY } from '../void-live-deploy/lib/rails/payment-methods.js';
import { methodsDoc } from '../void-live-deploy/lib/rails/registry.js';

test('the registry covers the families and the doc is generated from it', () => {
  const json = JSON.parse(readFileSync(new URL('../void-live-deploy/data/payment-methods.json', import.meta.url), 'utf8'));
  const doc = readFileSync(new URL('../docs/payments/methods.md', import.meta.url), 'utf8');
  assert.deepEqual(json, REGISTRY);
  assert.equal(doc, methodsDoc(REGISTRY));
  const families = new Set(REGISTRY.methods.map((m) => m.family));
  for (const f of ['card', 'wallet', 'bank', 'bnpl', 'mobile', 'voucher', 'crypto', 'carrier', 'gift', 'manual']) assert.ok(families.has(f), f);
  for (const id of ['visa', 'rupay', 'elo', 'pix', 'upi', 'm-pesa', 'oxxo', 'btc', 'zelle', 'paypal', 'klarna']) assert.ok(REGISTRY.methods.some((m) => m.id === id), id);
  assert.ok(REGISTRY.methods.length >= 120);
  assert.ok(REGISTRY.rails.gumroad && REGISTRY.rails.boku.kind === 'stub');
});
