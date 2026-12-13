// node --test tools/honest-cart-gaps.test.mjs: QA round 5 (2026-12-13) found three gaps; each stays fixed.
//   1. fallback cart (no one-session Stripe checkout): 2+ lines never show a combined "Checkout · $total" that opens only line #1;
//      each line has its own priced Pay button; subscriptions count in the total ("+ $X/mo")
//   2. fallback cart with 1 line: one button with that line's exact price, opening that line's checkout
//   3. Ask: Shopify/Wix checkout asks name Stripe and Gumroad and say Shopify/Wix checkout is not live yet
//   4. /rom-workbench/ opens the ROM Workbench, which /nes/, /arcade/ and /cheat-codes/ link
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');
const PAGES = ['void-live-deploy/store/index.html', 'void-live-deploy/store/receipt/index.html'];

// run the page's own cart helpers and draw() against a tiny fake DOM
function cartHarness(page, provider, cart, products) {
  const h = read(page);
  const a = h.indexOf('const payLink = (p)'), b = h.indexOf('\nasync function load() {');
  assert.ok(a > 0 && b > a, 'cart code found');
  const src = h.slice(a, b);
  const els = {};
  const el = (id) => (els[id] ||= { id, innerHTML: '', textContent: '', hidden: false, disabled: false, href: '' });
  const $ = (s) => el(s.replace('#', ''));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const usdCents = (c) => '$' + (c / 100).toFixed(2);
  const cartTotals = (lines) => { const subtotal = lines.reduce((x, l) => x + l.cents * l.qty, 0); return { subtotal, total: subtotal }; };
  const cartUrl = () => '/store/';
  const fn = new Function('$', 'esc', 'usdCents', 'cartTotals', 'cartUrl', 'products', 'provider', 'cart', src + '\n;draw(); return {};');
  fn($, esc, usdCents, cartTotals, cartUrl, products, provider, cart);
  return els;
}
const products = [
  { id: 'join-the-team', name: 'Join the Team', cents: 100, stripeLink: 'https://buy.stripe.com/one', buy: 'https://moonbeam846.gumroad.com/l/join-the-team' },
  { id: 'big-board', name: 'The Big Board', cents: 2500, every: 'month', stripeLink: 'https://buy.stripe.com/board', buy: 'https://moonbeam846.gumroad.com/l/gqsgib' },
  { id: 'one-time-fix', name: 'Automation Cleanup', cents: 2500, stripeLink: 'https://buy.stripe.com/fix', buy: 'https://moonbeam846.gumroad.com/l/eozcma' },
  { id: 'void-monthly', name: 'MultiVerse', cents: 4900, every: 'month', buy: 'https://moonbeam846.gumroad.com/l/yinmj' },
];

for (const page of PAGES) {
  test('1. multi-line fallback cart: no combined Checkout, per-line priced Pay, subscriptions counted: ' + page, () => {
    const e = cartHarness(page, 'gumroad', [{ id: 'join-the-team', qty: 1 }, { id: 'big-board', qty: 1 }, { id: 'one-time-fix', qty: 1 }], products);
    assert.equal(e.pay.hidden, true, 'the combined checkout button is hidden');
    assert.doesNotMatch(e.items.innerHTML + (e.pay.hidden ? '' : e.pay.textContent), /Checkout · \$/);
    const pays = [...e.items.innerHTML.matchAll(/<a class="btn" href="([^"]+)"[^>]*data-cartpay="([^"]+)">([^<]+)<\/a>/g)].map((m) => ({ href: m[1], id: m[2], label: m[3] }));
    assert.deepEqual(pays.map((p) => p.label), ['Pay $1.00', 'Pay $25.00', 'Pay $25.00/mo']);
    assert.deepEqual(pays.map((p) => p.href), ['https://buy.stripe.com/one', 'https://buy.stripe.com/fix', 'https://buy.stripe.com/board']);
    assert.equal(e.total.textContent, '$26.00 + $25.00/mo');
    assert.match(e.items.innerHTML, /\$25\.00\/mo/, 'the subscription line shows /mo');
  });

  test('1b. subscriptions-only and monthly totals are honest: ' + page, () => {
    const e = cartHarness(page, 'gumroad', [{ id: 'big-board', qty: 1 }, { id: 'void-monthly', qty: 1 }], products);
    assert.equal(e.pay.hidden, true);
    assert.equal(e.total.textContent, '$74.00/mo');
    assert.equal(e.totrow.hidden, false);
    const one = cartHarness(page, 'gumroad', [{ id: 'big-board', qty: 1 }], products);
    assert.equal(one.total.textContent, '$25.00/mo');
    assert.equal(one.pay.hidden, false);
    assert.equal(one.pay.textContent, 'Pay $25.00/mo');
  });

  test('2. single-line fallback cart shows that line\'s exact price and opens its checkout: ' + page, () => {
    const e = cartHarness(page, 'gumroad', [{ id: 'join-the-team', qty: 1 }], products);
    assert.equal(e.pay.hidden, false);
    assert.equal(e.pay.textContent, 'Pay $1.00');
    assert.equal(e.total.textContent, '$1.00');
    assert.doesNotMatch(e.items.innerHTML, /data-cartpay=/, 'one line, one button');
    const h = read(page);
    assert.match(h, /if \(provider !== 'stripe'\) \{ if \(all\.length === 1 && payLink\(all\[0\]\.p\)\) window\.open\(payLink\(all\[0\]\.p\)/, 'the single button opens that line\'s own checkout');
    assert.doesNotMatch(h, /const first = once\.find\(\(l\) => payLink\(l\.p\)\)/, 'no button opens "the first" line of a bigger cart');
  });

  test('stripe one-session mode keeps the whole-cart Checkout and counts subscriptions: ' + page, () => {
    const e = cartHarness(page, 'stripe', [{ id: 'join-the-team', qty: 1 }, { id: 'one-time-fix', qty: 1 }, { id: 'big-board', qty: 1 }], products);
    assert.equal(e.pay.hidden, false);
    assert.equal(e.pay.textContent, 'Checkout · $26.00 now + $25.00/mo separately');
    assert.equal(e.total.textContent, '$26.00 + $25.00/mo');
    assert.doesNotMatch(e.items.innerHTML, /data-cartpay=/);
    const o = cartHarness(page, 'stripe', [{ id: 'join-the-team', qty: 1 }, { id: 'one-time-fix', qty: 1 }], products);
    assert.equal(o.pay.textContent, 'Checkout · $26.00');
  });
}

test('3. Ask answers Shopify/Wix checkout asks with Stripe, Gumroad, and "not live yet"', async () => {
  const { isPayAsk, payAnswer } = await import('../void-live-deploy/lib/pay-honest.js');
  for (const q of ['Can I check out with Shopify or Wix?', 'Can I pay with Wix?', 'Do you accept Shopify checkout?', 'which payment methods do you support?', 'which checkout methods does Verse support?']) assert.ok(isPayAsk(q), q);
  assert.ok(!isPayAsk('what is the capital of france'));
  const t = payAnswer();
  assert.match(t, /Stripe \(card, Apple Pay, Google Pay\)/); assert.match(t, /Gumroad/);
  assert.match(t, /Shopify and Wix checkout are not live on Verse yet/);
  assert.match(t, /\[the store\]\(\/store\/\)/);
  assert.doesNotMatch(t, /only checkout Verse uses today is the Gumroad/);
  const { onRequestPost } = await import('../void-live-deploy/functions/api/answer.js');
  let called = 0;
  const env = { AI: { run: async () => { called++; return { response: 'x' }; } } };
  const r = await onRequestPost({ request: new Request('https://a-to-mind.com/api/answer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ask: 'Can I check out with Shopify or Wix?' }) }), env });
  const j = await r.json();
  assert.equal(j.note, 'pay-honest'); assert.equal(called, 0);
  assert.match(j.answer, /Stripe/); assert.match(j.answer, /Gumroad/); assert.match(j.answer, /not live on Verse yet/);
});

test('4. /rom-workbench/ opens the workbench, which links the retro pages', () => {
  const red = read('void-live-deploy/_redirects');
  assert.match(red, /^\/rom-workbench\/? \/games\/rom-workbench\/ 301$/m);
  const stub = read('void-live-deploy/rom-workbench/index.html');
  assert.match(stub, /url=\/games\/rom-workbench\//, 'the short name is a bare forward to the workbench, not a second page');
  assert.ok(!/isn.t live yet/i.test(stub));
  const h = read('void-live-deploy/games/rom-workbench/index.html');
  assert.match(h, /<h1>[\s\S]*ROM Workbench<\/h1>/);
  for (const l of ['/nes/', '/arcade/', '/cheat-codes/']) assert.ok(read('void-live-deploy' + l + 'index.html').includes('/games/rom-workbench/'), l + ' links the workbench');
  assert.doesNotMatch(h, /no sign-?up/i);
});
