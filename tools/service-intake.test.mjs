// Service intake saves answers, then the page may open only a Stripe checkout.
// Run: node --test tools/service-intake.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { intakeServices, dollars, cleanIntake, checkoutNext } from '../void-live-deploy/lib/layer/service-intake.js';
import catalog from '../void-live-deploy/lib/store-products.js';
import { onRequestPost, onRequestGet } from '../void-live-deploy/functions/api/services.js';

const answers = { business: 'Northwind', email: 'ada@example.com', tools: 'Make', want: 'Send the weekly report', urgency: 'This week', else: '', extra: 'Fridays' };

test('the four services match the store catalog names and prices, and the page names no other checkout', () => {
  const page = readFileSync(new URL('../void-live-deploy/services/index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../void-live-deploy/services/app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(page + app, /gumroad|checkout\.stripe\.com/i);
  assert.match(page, /input:not\(\[type=radio\]\)/);
  assert.match(page, /input\[type=radio\]\s*\{[^}]*width:\s*auto/);
  assert.match(app, /\/api\/store\/checkout/);
  for (const s of intakeServices()) {
    const row = catalog.find((p) => p.id === s.id);
    assert.equal(s.name, row.name);
    assert.equal(s.cents, row.cents);
    assert.ok(page.includes(s.name), s.name);
    assert.ok(page.includes(dollars(s.cents)), dollars(s.cents));
  }
  assert.equal(dollars(4900), '$49');
  assert.equal(dollars(10000), '$100');
});

test('a bad intake is refused, Stripe is the only next step, and a saved row stays when checkout is down', async () => {
  assert.equal(cleanIntake({ service: 'nope', answers }).ok, false);
  assert.match(cleanIntake({ service: 'one-time-fix', answers: { ...answers, email: 'nope' } }).error, /email/);
  const ok = cleanIntake({ service: 'one-time-fix', answers });
  assert.equal(ok.ok, true);
  assert.equal(checkoutNext(503, { error: 'checkout unavailable' }).down, true);
  assert.match(checkoutNext(503, {}).say, /temporarily down/);
  assert.equal(checkoutNext(200, { mode: 'stripe', url: 'https://checkout.stripe.com/c/pay/cs_test' }).go.startsWith('https://checkout.stripe.com/'), true);
  assert.equal(checkoutNext(200, { mode: 'other', urls: ['https://example.invalid/pay'] }).down, true);
  const db = memory();
  const post = (body) => onRequestPost({ request: new Request('https://a-to-mind.com/api/services', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: { DB: db } });
  const saved = await post({ service: 'first-automation-setup', answers });
  assert.equal(saved.status, 201);
  const body = await saved.json();
  assert.equal(body.saved, true);
  assert.match(body.id, /^in_/);
  const owner = await onRequestGet({ request: new Request('https://a-to-mind.com/api/services', { headers: { authorization: 'Bearer owner-example' } }), env: { DB: db, READ_TOKEN: 'owner-example' } });
  assert.equal(owner.status, 200);
  const list = await owner.json();
  assert.equal(list.intakes[0].email, 'ada@example.com');
  assert.equal(list.intakes[0].service, 'first-automation-setup');
  const stranger = await onRequestGet({ request: new Request('https://a-to-mind.com/api/services'), env: { DB: db, READ_TOKEN: 'owner-example' } });
  assert.equal(stranger.status, 401);
});

function memory() {
  const rows = [];
  const stmt = (sql, a = []) => ({
    bind: (...b) => stmt(sql, b),
    run: async () => { if (/^CREATE/.test(sql)) return {}; if (/INSERT INTO void_service_intake/.test(sql)) { rows.push({ id: a[0], service: a[1], email: a[2], answers: a[3], status: a[4], at: a[5] }); return {}; } throw new Error(sql); },
    all: async () => ({ results: rows }),
  });
  return { prepare: (sql) => stmt(sql) };
}
