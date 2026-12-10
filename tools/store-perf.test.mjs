// Store 3D preview lazy-loading & idle pause checks. Run: node --test tools/store-perf.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../void-live-deploy');
const storeHtml = readFileSync(resolve(root, 'store/index.html'), 'utf8');
const receiptHtml = readFileSync(resolve(root, 'store/receipt/index.html'), 'utf8');

test('store 3D previews lazy-load via IntersectionObserver and pause when hidden or reduced-motion', () => {
  const fn = storeHtml.slice(storeHtml.indexOf('function previews()'));
  assert.match(fn, /IntersectionObserver/);
  assert.match(fn, /document\.hidden/);
  assert.match(fn, /prefers-reduced-motion:\s*reduce/);
  assert.match(fn, /\/vendor\/three-r180a\/build\/three\.module\.min\.js/);
  assert.match(storeHtml, /\$\{ICON\[p\.kind\] \|\| ICON\.download\}/);
  assert.equal(/\p{Extended_Pictographic}/u.test(storeHtml), false, 'store/index.html must not contain emoji');
  assert.equal(receiptHtml, storeHtml, 'store/receipt/index.html matches store/index.html');
});
