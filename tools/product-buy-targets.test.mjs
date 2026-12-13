// Product & checkout landing page mobile 44px tap target checks. Run: node --test tools/product-buy-targets.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../void-live-deploy');

test('product and checkout landing pages enforce >= 44px .buy button tap height', () => {
  for (const rel of ['fix/one-time/index.html', 'fix/audit/index.html', 'first-automation-setup/index.html', 'keep-it-running/index.html', 'code-review/index.html']) {
    const html = readFileSync(resolve(root, rel), 'utf8');
    assert.match(html, /\.buy\s*\{[^}]*min-height:\s*44px/, rel + ' .buy missing min-height: 44px');
  }
});
