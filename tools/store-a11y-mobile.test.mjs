// Store heading order, cart badge update, & mobile 44px touch target checks. Run: node --test tools/store-a11y-mobile.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../void-live-deploy');
const storeHtml = readFileSync(resolve(root, 'store/index.html'), 'utf8');
const receiptHtml = readFileSync(resolve(root, 'store/receipt/index.html'), 'utf8');

test('store uses h2 card headings (no skipped h3 under h1), updates #count badge, and enforces 44px mobile tap targets', () => {
  assert.doesNotMatch(storeHtml, /<h3>/);
  assert.match(storeHtml, /<div class="body"><h2>\$\{esc\(p\.name\)\}<\/h2>/);
  assert.match(storeHtml, /button,\.btn\{[^}]*min-height:\s*44px/);
  assert.match(storeHtml, /\.qbtn\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/);
  assert.match(storeHtml, /#cart a\[data-rm\]\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/);
  assert.match(storeHtml, /\.controls input,\.controls select\{[^}]*min-height:\s*44px/);
  assert.match(storeHtml, /\$\('#count'\)\.textContent\s*=\s*n;/);
  assert.equal(receiptHtml, storeHtml, 'store/receipt/index.html matches store/index.html');
});
