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
  assert.match(page, /\$\('#pay'\)\.hidden = !once\.length \|\| provider !== 'stripe'/);
  assert.match(page, /\$\('#pay'\)\.disabled = !once\.length/);
  assert.ok(!page.includes('Checkout on Gumroad ('), 'no Gumroad N-tabs button in the cart');
  assert.match(page, /data-subscribe=/, 'subscriptions get their own subscribe button, labelled by their period');
  assert.match(page, /async function load\(\) \{[\s\S]*?\n\s*draw\(\);/, 'load renders the persisted cart: header count and drawer survive a reload (cart-count-sync)');
  assert.match(page, /\$\('#cartx'\)\.onclick = \(\) => \{ \$\('#cart'\)\.hidden = true; \}/);
});
