// node --test tools/store-checkout-links.test.mjs: the money paths the live QA of 2026-12-13 found walled off, each kept open.
//   1. Ask's buy links are real links (lib/md.js), and only safe addresses ever become an href
//   2. the store cart always has a Checkout: one Stripe session when the key reaches the functions, else each line's own card checkout
//   3. every product card has its three pictures, and every picture is a real file
//   4. /agents.txt shows the cash register: the x402 catalog, all its paid calls at their price, and the store's prices
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); // what the home page's esc does (textContent -> innerHTML)

test('1. a buy link in an answer is a clickable link', async () => {
  const { mdBlock } = await import('../void-live-deploy/lib/md.js');
  assert.equal(mdBlock('Start here: [Automation Cleanup, $25](https://a-to-mind.com/store/#one-time-fix)', esc),
    '<p>Start here: <a href="https://a-to-mind.com/store/#one-time-fix" target="_blank" rel="noopener">Automation Cleanup, $25</a></p>');
  assert.equal(mdBlock('[the store](/store/)', esc), '<p><a href="/store/">the store</a></p>', 'a same-site link stays in the tab');
  assert.equal(mdBlock('**[Buy now](https://buy.stripe.com/abc_def_ghi)** and snake_case_name', esc),
    '<p><b><a href="https://buy.stripe.com/abc_def_ghi" target="_blank" rel="noopener">Buy now</a></b> and snake_case_name</p>', 'underscores in an address are never italics');
  assert.match(mdBlock('- [Pay](https://buy.stripe.com/x?a=1&b=2)', esc), /<li><a href="https:\/\/buy\.stripe\.com\/x\?a=1&amp;b=2"/, 'a link in a list item');
});

test('1b. only http, https and same-site addresses become links', async () => {
  const { mdBlock } = await import('../void-live-deploy/lib/md.js');
  for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(document.cookie)', 'data:text/html,<script>x</script>', '//evil.example/x', 'vbscript:x', ' javascript:alert(1)']) {
    const h = mdBlock('[click](' + bad + ')', esc);
    assert.doesNotMatch(h, /<a /, bad);
    assert.doesNotMatch(h, /javascript:|vbscript:|data:text/i, bad);
  }
  const h = mdBlock('[z](https://a.b/"onmouseover=alert(1))', esc);
  assert.doesNotMatch(h, /onmouseover=alert\(1\)"/, 'a quote never closes the href');
  assert.doesNotMatch(h, /<a [^>]*onmouseover/i);
  assert.equal(mdBlock('<script>x</script> [a](https://x.y)', esc), '<p>&lt;script&gt;x&lt;/script&gt; <a href="https://x.y" target="_blank" rel="noopener">a</a></p>', 'the rest is still escaped');
  assert.equal(mdBlock('[a<b>](https://x.y)', esc), '<p><a href="https://x.y" target="_blank" rel="noopener">a&lt;b&gt;</a></p>', 'the label stays escaped');
});

for (const page of ['void-live-deploy/store/index.html', 'void-live-deploy/store/receipt/index.html']) {
  test('2. the cart always has a Checkout: ' + page, () => {
    const h = read(page);
    assert.doesNotMatch(h, /Pay on each item/, 'no "pay on each item" note');
    assert.match(h, /\$\('#pay'\)\.hidden = !showPay;/, 'with one-session Stripe checkout, Checkout shows whenever the cart has a one-off item; without it, only for a one-line cart (tools/honest-cart-gaps.test.mjs)');
    assert.match(h, /fetch\('\/api\/store\/checkout', \{ method: 'POST', body: JSON\.stringify\(\{ items: once\.map\(\(l\) => l\.id\), qty:/, 'the whole cart goes to one checkout session');
    assert.match(h, /if \(provider !== 'stripe'\) \{ if \(all\.length === 1 && payLink\(all\[0\]\.p\)\) window\.open\(payLink\(all\[0\]\.p\)/, 'without the Stripe key, the one-line button opens that line\'s real card checkout; a bigger cart uses each line\'s own Pay');
    assert.match(h, /data-cartpay=/, 'every line has its own Pay');
    assert.match(h, /const payLink = \(p\) => \(p && \([^\n]*\? p\.stripeLink : p\.buy\)\)/, 'Stripe Payment Links come first, then Gumroad');
  });
}

test('2b. every product a cart can hold has a card checkout or Gumroad', async () => {
  const { publicCatalog } = await import('../void-live-deploy/lib/store.js');
  for (const p of publicCatalog().filter((p) => !p.soon && p.cents > 0)) assert.ok(/^https:\/\/buy\.stripe\.com\//.test(p.stripeLink || '') || p.buy, p.id);
});

test('3. every product card has three pictures that exist', async () => {
  const { publicCatalog } = await import('../void-live-deploy/lib/store.js');
  const { galleryArt, PRODUCT_IMAGES } = await import('../void-live-deploy/lib/store-art.js');
  for (const p of publicCatalog()) {
    const imgs = PRODUCT_IMAGES[p.id];
    assert.equal(imgs && imgs.length, 3, p.id + ' has three pictures');
    for (const src of imgs) assert.ok(existsSync(resolve(root, 'void-live-deploy' + src)), src);
    const g = galleryArt(p);
    assert.match(g.main, /class="gal-main"/, p.id);
    assert.equal((g.thumbs.match(/data-gal="/g) || []).length, 3, p.id + ' has three thumbnails');
  }
  const h = read('void-live-deploy/store/index.html');
  assert.match(h, /gal \? gal\.main : cardArt\(p, ICON\)/, 'the grid draws the gallery');
  assert.match(h, /closest\('\[data-gal\],\[data-gal3d\]'\)/, 'a thumbnail click swaps the picture');
});

test('4. /agents.txt shows the cash register', async () => {
  const t = read('void-live-deploy/agents.txt');
  const { SERVICES } = await import('../void-live-deploy/lib/x402.js');
  assert.match(t, /https:\/\/a-to-mind\.com\/api\/x402 /);
  const open = Object.keys(SERVICES);
  assert.match(t, new RegExp('Paid calls \\(' + open.length + ', \\$0\\.05 each\\)'));
  for (const id of open) assert.match(t, new RegExp('POST https://a-to-mind\\.com/api/x402/' + id + '\\b'), id);
  assert.match(t, /X-PAYMENT/); assert.match(t, /PAYMENT-SIGNATURE/); assert.match(t, /402/);
  const { publicCatalog } = await import('../void-live-deploy/lib/store.js');
  for (const p of publicCatalog()) assert.ok(t.includes('- ' + p.name + ': ' + p.price), p.name + ' at ' + p.price);
  assert.match(t, /https:\/\/a-to-mind\.com\/api\/store\/catalog/);
  assert.doesNotMatch(t, /no sign-?up/i);
});
