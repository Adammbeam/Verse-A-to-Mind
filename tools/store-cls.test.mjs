// Store CLS prevention checks: synchronous publicCatalog render, reserved layout height, and ok-checked fetch. Run: node --test tools/store-cls.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../void-live-deploy');
const storeHtml = readFileSync(resolve(root, 'store/index.html'), 'utf8');
const receiptHtml = readFileSync(resolve(root, 'store/receipt/index.html'), 'utf8');

test('store renders publicCatalog synchronously before fetching live catalog and reserves layout space', () => {
  assert.match(storeHtml, /scrollbar-gutter:\s*stable/);
  assert.match(storeHtml, /\.grid\{[^}]*min-height:\s*70vh/);
  assert.match(storeHtml, /import\s*\{[^}]*publicCatalog[^}]*\}\s*from\s*'\/lib\/store\.js'/);
  const loadFn = storeHtml.slice(storeHtml.indexOf('async function load()'), storeHtml.indexOf('function renderGrid()'));
  const seedIdx = loadFn.indexOf('products = publicCatalog()');
  const firstRenderIdx = loadFn.indexOf('renderGrid()');
  const fetchIdx = loadFn.indexOf("fetch('/api/store/catalog')");
  assert.ok(seedIdx !== -1 && firstRenderIdx > seedIdx && fetchIdx > firstRenderIdx, 'seed and initial renderGrid run before fetch');
  assert.match(loadFn, /res\s*&&\s*res\.ok/);
  assert.equal(receiptHtml, storeHtml, 'store/receipt/index.html matches store/index.html');
});
