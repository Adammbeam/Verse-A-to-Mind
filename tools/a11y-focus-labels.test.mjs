// Blind / keyboard-only QA (2026-12-13): Tab never takes a suggestion, the cart drawer is a dialog that takes and returns focus,
// answers land right after the Ask bar in reading order, and store buttons name their product.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(resolve(root, f), 'utf8');
const home = read('void-live-deploy/index.html');
const STORES = ['void-live-deploy/store/index.html', 'void-live-deploy/store/receipt/index.html'];

test('1. Tab and Shift+Tab never insert a suggestion in the Ask bar', () => {
  assert.doesNotMatch(home, /e\.key === 'Tab'[^\n]*hintList/, 'no Tab handler may take a hint');
  assert.doesNotMatch(home, /hintList[^\n]*e\.key === 'Tab'/, 'no Tab handler may take a hint');
  assert.match(home, /e\.key === 'ArrowRight'[^\n]*hintList\.length[^\n]*input\.selectionStart === input\.value\.length/, 'ArrowRight at the end of the typed text takes the suggestion instead');
});

test('2. the cart drawer is a dialog that moves focus in, closes on Escape and gives focus back', () => {
  for (const f of STORES) {
    const s = read(f);
    assert.match(s, /<aside id="cart" hidden role="dialog" aria-modal="true" aria-labelledby="cart-title"/, f);
    assert.match(s, /<b id="cart-title">Your cart<\/b>/, f);
    assert.match(s, /function openCart\(from\) \{[^\n]*cartOpener = /, f + ': opening saves the opener');
    assert.match(s, /function openCart\(from\) \{[^\n]*\.focus\(/, f + ': opening moves focus into the drawer');
    assert.match(s, /e\.key === 'Escape' && !\$\('#cart'\)\.hidden\) \{ e\.preventDefault\(\); closeCart\(\); \}/, f + ': Escape closes');
    assert.match(s, /function closeCart\(\) \{[^\n]*back\.focus\(/, f + ': closing restores focus');
    assert.match(s, /\$\('#cartx'\)\.onclick = \(\) => closeCart\(\);/, f);
    assert.match(s, /save\(\); openCart\(t\); \}/, f + ': Add to cart opens the drawer with focus');
    assert.doesNotMatch(s, /\$\('#cart'\)\.hidden = !\$\('#cart'\)\.hidden;/, f + ': the old toggle skipped focus handling');
  }
});

test('3. the answer container sits right after the Ask bar with aria-live, and cards mount inside it', () => {
  const dockEnd = home.indexOf('<div id="away-note"');
  const dock = home.indexOf('<div id="dock"');
  const ans = home.indexOf('<div id="ask-answers" aria-live="polite"');
  assert.ok(dock > 0 && dockEnd > dock && ans > dockEnd, 'ask-answers follows the dock');
  const between = home.slice(home.indexOf('</div>', dockEnd) + 6, ans);
  assert.doesNotMatch(between, /<(a|button|input|nav|footer)\b/, 'nothing focusable sits between the Ask bar and the answers');
  assert.match(home, /\(document\.getElementById\('ask-answers'\) \|\| document\.body\)\.appendChild\(el\)/);
  assert.doesNotMatch(home, /else document\.body\.appendChild\(el\); \/\/ the newest answer/);
});

test('4. store card buttons carry product-specific aria-labels, escaped', () => {
  for (const f of STORES) {
    const s = read(f);
    assert.match(s, /data-add="\$\{p\.id\}" aria-label="Add \$\{esc\(p\.name\)\} to cart">Add to cart<\/button>/, f);
    assert.match(s, /\(p\.every \? 'Subscribe to ' : 'Buy '\) \+ esc\(p\.name\) \+ ' with Stripe'/, f);
    assert.match(s, /'Buy ' \+ esc\(p\.name\) \+ ' on Gumroad'/, f);
    assert.doesNotMatch(s, /<button data-add="\$\{p\.id\}">Add to cart<\/button>/, f + ': no unlabelled Add to cart');
    assert.doesNotMatch(s, /rel="noopener">Buy \$\{o\.id === 'stripe'/, f + ': no unlabelled Buy link');
  }
});
