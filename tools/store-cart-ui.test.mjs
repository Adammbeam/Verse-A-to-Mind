// The cart drawer hides Checkout while it has no one-off items (one Stripe session; subscriptions go separately) and has a close control.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const page = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../void-live-deploy/store/index.html'), 'utf8');

test('an empty cart hides Checkout and the drawer can close', () => {
  assert.match(page, /id="cartx"/);
  assert.match(page, /aria-label="Close cart"/);
  assert.match(page, /\$\('#pay'\)\.hidden = !showPay;/);
  assert.match(page, /const showPay = fallback \? !!\(one && payLink\(one\.p\)\) : once\.length > 0;/, 'an empty cart hides Checkout');
  assert.match(page, /\$\('#pay'\)\.disabled = !showPay/); // an empty cart disables Checkout
  assert.ok(!page.includes('Checkout on Gumroad ('), 'no Gumroad N-tabs button in the cart');
  assert.match(page, /data-subscribe=/, 'subscriptions get their own subscribe button, labelled by their period');
  assert.match(page, /data-buy=/, 'a service card has one Buy door');
  assert.match(page, /placeholder="Phone or email"/, 'the service intake asks for a phone or email');
  assert.match(page, /What do you use now/, 'the service intake asks what they use now');
  assert.ok(!page.includes('Tip more'), 'no tip prompt on the site checkout');
  assert.match(page, /p\.price\.replace\(' a ' \+ p\.every, '\/' \+ p\.every\)/, 'recurring card prices show /month');
  assert.match(page, /async function load\(\) \{[\s\S]*?\n\s*draw\(\);/, 'load renders the persisted cart: header count and drawer survive a reload (cart-count-sync)');
  assert.match(page, /\$\('#cartx'\)\.onclick = \(\) => \{ \$\('#cart'\)\.hidden = true; \}/);
});
