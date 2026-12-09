// The cart drawer hides Checkout while it is empty and has a close control. The checkout request itself is unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const page = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../void-live-deploy/store/index.html'), 'utf8');

test('an empty cart hides Checkout and the drawer can close', () => {
  assert.match(page, /id="cartx"/);
  assert.match(page, /aria-label="Close cart"/);
  assert.match(page, /\$\('#pay'\)\.hidden = !lines\.length/);
  assert.match(page, /\$\('#pay'\)\.disabled = !lines\.length/);
  assert.match(page, /\$\('#cartx'\)\.onclick = \(\) => \{ \$\('#cart'\)\.hidden = true; \}/);
});
