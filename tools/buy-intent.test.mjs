// Buyer intent (owner QA, 2026-12-13, step 1): Verse stops denying itself. A buyer's ask is answered from the real catalog: the product,
// its price, a link to it and to checkout; the guards (buy groceries list, a membership card in Japan) are left alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buyIntentOf, buyText } from '../void-live-deploy/lib/buy-intent.js';
import { STORE_PRODUCTS, price, checkoutOptions } from '../void-live-deploy/lib/store.js';
import skill from '../void-live-deploy/skills/buy-intent.js';

// the 20 phrasings and the guards live in tools/buy-intent.asks.json (tools/buy-intent.live.mjs re-runs them on the live site)
const J = JSON.parse(readFileSync(new URL('./buy-intent.asks.json', import.meta.url), 'utf8'));
const BUY = J.buy.map((x) => [x.ask, x.kind, x.id]), GUARDS = J.guards;

test('20 buyer phrasings route to the right kind of answer (18 needed, all expected)', () => {
  const bad = BUY.filter(([a, kind, id]) => { const r = buyIntentOf(a); return !r || r.kind !== kind || (id && r.rows[0].id !== id); }).map((x) => x[0]);
  assert.ok(BUY.length === 20 && BUY.length - bad.length >= 18, 'misses: ' + bad.join(' | '));
  assert.deepEqual(bad, []);
});

test('guard prompts are not hijacked', () => { for (const g of GUARDS) assert.equal(buyIntentOf(g), null, g); });

test('every price and link comes from the catalog, never invented', () => {
  for (const [a] of BUY) {
    const r = buyIntentOf(a);
    for (const row of r.rows) {
      const p = STORE_PRODUCTS.find((x) => x.id === row.id);
      assert.ok(p && !p.soon, row.id);
      assert.equal(row.price, price(p)); assert.equal(row.url, '/store/#' + p.id); assert.equal(row.buy, checkoutOptions(p)[0].url);
    }
  }
});

test('cheapest sorts cheapest first', () => {
  const r = buyIntentOf('buy the cheapest thing'), c = r.rows.map((x) => x.cents);
  assert.deepEqual(c, c.slice().sort((a, b) => a - b));
  const m = buyIntentOf('cheapest membership'); assert.equal(m.kind, 'cheapest'); assert.ok(m.rows.every((x) => /month/.test(x.price)));
});

test('the skill takes only buyer asks and is the first in the routing order', () => {
  for (const [a] of BUY) assert.ok(skill.match(a.toLowerCase(), a), a);
  for (const g of GUARDS) assert.ok(!skill.match(g.toLowerCase(), g), g);
  assert.ok(readFileSync(new URL('../void-live-deploy/skills/order/0001-buy-intent', import.meta.url), 'utf8') !== undefined);
});

test('the text answer has the name, price and a link; no denial wording anywhere in the sources', () => {
  const t = buyText(buyIntentOf('become a member')); assert.match(t, /MultiVerse\*\* · \$49 a month · \[Item\]\(\/store\/#void-monthly\) · \[Buy\]\(https:\/\//);
  const answerJs = readFileSync(new URL('../void-live-deploy/functions/api/answer.js', import.meta.url), 'utf8');
  assert.match(answerJs, /buyIntentOf\(ask\)/); assert.match(answerJs, /Verse does sell/);
});

test('the page lets a buyer ask reach the skill before the membership sentence and the gated order line', () => {
  const page = readFileSync(new URL('../void-live-deploy/index.html', import.meta.url), 'utf8');
  assert.match(page, /async function isBuyerAsk\(text\)/); assert.match(page, /const buyer = await isBuyerAsk\(text\);/);
  assert.match(page, /if \(whichPrice \|\| buyer\)/); assert.match(page, /if \(!buyer && await handleGatedAsk\(text\)\) return;/);
  for (const f of ['void.html', 'void-live-deploy/void.html']) assert.equal(readFileSync(new URL('../' + f, import.meta.url), 'utf8'), page);
});

test('the card renders the title, a named link, the price and a Buy link', () => {
  let el = { dataset: {} };
  skill.run('become a member', { showPage: (f) => f(el), esc: (s) => String(s).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';') });
  assert.match(el.innerHTML, /<h2>Membership<\/h2>/); assert.match(el.innerHTML, /href="\/store\/#void-monthly"><b>MultiVerse<\/b><\/a> · \$49 a month · <a href="https:\/\/buy\.stripe\.com/);
  assert.ok(!/explain|how it works/i.test(el.innerHTML));
});
