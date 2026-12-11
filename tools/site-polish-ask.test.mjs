// Unit tests for site-polish-ask (items #1-#5): non-empty welcome stage, stable non-clashing card art, compact full offers list, echoed prompt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { worthy, answerText } from '../void-live-deploy/lib/card-forge.js';
import { CARD_CSS } from '../void-live-deploy/lib/card-frame.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');

test('ask polish: data-no-forge opts out of mismatched Forge paintings and answerText skips .vc-asked', () => {
  const card = { classList: { contains: () => false }, dataset: { noForge: '1' }, _vcSubject: 'store' };
  assert.equal(worthy(card, { key: 'store', typeLine: 'Skill' }), false);
  const el = {
    children: [
      { matches: (s) => s.includes('.vc-asked'), textContent: 'what can i buy' },
      { matches: () => false, textContent: 'MultiVerse and tools' },
    ],
  };
  assert.equal(answerText(el), 'MultiVerse and tools');
});

test('ask polish: card CSS keeps asked prompt, compact offer list, and zero display:none', () => {
  assert.ok(CARD_CSS.includes('.vc-asked'), '.vc-asked CSS missing');
  assert.ok(CARD_CSS.includes('[data-card-compact]'), 'compact offer list CSS missing');
  assert.doesNotMatch(CARD_CSS, /display:none/);
});

test('ask polish: store and services skills enable noForge and cardCompact', () => {
  for (const f of ['void-live-deploy/skills/store.js', 'void-live-deploy/skills/services.js']) {
    const src = read(f);
    assert.match(src, /dataset\.noForge\s*=\s*'1'/, f);
    assert.match(src, /dataset\.cardCompact\s*=\s*'1'/, f);
  }
});

test('ask polish: void-cosmos starfield fades in at HOME instead of 0 opacity', () => {
  const src = read('void-live-deploy/lib/void-cosmos.js');
  assert.match(src, /clamp\(\.72\s*\+\s*\(cam\.scaleLog\s*-\s*LOG_MIN\)/);
});

test('ask polish: home page copies match, show welcome stage cleanly, and preserve dataset.ask', () => {
  const a = read('void.html');
  assert.equal(a, read('void-live-deploy/index.html'));
  assert.equal(a, read('void-live-deploy/void.html'));
  const m = a.match(/<div id="void-welcome"[\s\S]*?<\/div><\/div>/);
  assert.ok(m, '#void-welcome missing');
  assert.doesNotMatch(m[0], /<a\b/i, 'no <a> links inside empty stage welcome');
  assert.doesNotMatch(m[0], /\btry:/i, 'no try: copy inside empty stage welcome');
  assert.match(a, /el\.dataset\.ask\s*=\s*currentAsk/);
});
