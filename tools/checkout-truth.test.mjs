// Checkout truth (Atom's plan step 2, 2026-12-13): the amount a buyer sees is the amount charged.
// With the one-session Stripe checkout, each line goes to Stripe with its real quantity and unit price, so the session total
// equals the cart total (qty 1 and qty 3). Without it, every cart quantity is locked to 1, because a per-item link charges one unit.
// And /terms/, /refunds/, /cancel/ and /contact/ are real pages, linked from the store, the cart and the receipt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { ADAPTERS, cartTotals } from '../void-live-deploy/lib/store.js';

const D = new URL('../void-live-deploy/', import.meta.url);
const page = readFileSync(new URL('store/index.html', D), 'utf8');

async function stripeAmount(items) {
  let body = '';
  const fetchImpl = async (_u, o) => { body = o.body; return { ok: true, json: async () => ({ url: 'https://checkout.stripe.com/x' }) }; };
  await ADAPTERS.stripe.checkout(items, { env: { STRIPE_SECRET_KEY: 'test' }, origin: 'https://a-to-mind.com', fetchImpl });
  const f = new URLSearchParams(body);
  let sum = 0; for (let i = 0; f.has(`line_items[${i}][quantity]`); i++) sum += +f.get(`line_items[${i}][quantity]`) * +f.get(`line_items[${i}][price_data][unit_amount]`);
  return sum;
}

for (const qty of [1, 3]) {
  test(`one-session Stripe checkout charges the cart total at quantity ${qty}`, async () => {
    const items = [{ id: 'a', name: 'A', cents: 100, qty }, { id: 'b', name: 'B', cents: 500, qty }];
    const shown = cartTotals(items.map((p) => ({ cents: p.cents, qty: p.qty }))).total;
    assert.equal(await stripeAmount(items), shown);
    assert.equal(shown, 600 * qty);
  });
}

test('without one-session checkout, the cart locks every quantity to 1', () => {
  assert.match(page, /const qtyLocked = \(\) => provider !== 'stripe';/);
  assert.match(page, /if \(qtyLocked\(\) && products\.length && cart\.some\(\(c\) => c\.qty > 1\)\) \{ cart\.forEach\(\(c\) => \{ c\.qty = 1; \}\)/, 'a saved or shared cart with qty 3 is brought back to 1');
  assert.match(page, /\$\{fallback \? 'Qty 1' : /, 'no + or − while locked');
  assert.match(page, /if \(l\) l\.qty = qtyLocked\(\) \? 1 :/, 'Add to cart twice stays at 1');
  assert.match(page, /if \(l && !qtyLocked\(\)\) \{ l\.qty = Math\.min\(9/, '+ does nothing while locked');
});

test('terms, refunds, cancel and contact are real pages, linked from the store, cart and receipt', () => {
  const redirects = readFileSync(new URL('_redirects', D), 'utf8');
  assert.doesNotMatch(redirects, /^\/terms\/? /m, '/terms/ is a page now, not a redirect to /limits/');
  for (const s of ['terms', 'refunds', 'cancel', 'contact']) {
    const u = new URL(s + '/index.html', D);
    assert.ok(existsSync(u), s);
    const h = readFileSync(u, 'utf8');
    assert.match(h, /<h1>[A-Z][a-z]+<\/h1>/);
    assert.match(h, /atom@a-to-mind\.com|\/limits\//);
    assert.match(page, new RegExp('href="/' + s + '/"'), 'store links ' + s);
  }
  assert.match(readFileSync(new URL('terms/index.html', D), 'utf8'), /href="\/limits\/"/);
  assert.match(readFileSync(new URL('store/receipt/index.html', D), 'utf8'), /href="\/refunds\/"/);
});
