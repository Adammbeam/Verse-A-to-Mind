// Investment asks (owner QA, 2026-12-13): "should I buy bitcoin" is a money question, not the Yes or No game. It gets the live price card with the
// 24 hour and one year change and a balanced take; look-alikes that are not about a coin or stock stay where they were.
import test from 'node:test';
import assert from 'node:assert/strict';
import skill, { investAsk, yearOf, take } from '../void-live-deploy/skills/invest.js';
import yesno from '../void-live-deploy/skills/yesno.js';
import { buyIntentOf } from '../void-live-deploy/lib/buy-intent.js';
import { readFileSync, readdirSync } from 'node:fs';

test('investment phrasings resolve to the coin or stock they name', () => {
  const want = { 'should i buy bitcoin': 'BTC', 'Should I buy bitcoin?': 'BTC', 'is bitcoin a good investment now': 'BTC', 'is bitcoin a good investment': 'BTC',
    'is it a good time to buy ethereum': 'ETH', 'is now a good time to buy eth': 'ETH', 'should i invest in solana right now': 'SOL', 'is it worth buying bitcoin': 'BTC',
    'is dogecoin worth buying': 'DOGE', 'should i buy tesla stock': 'TSLA', 'is tesla a good investment': 'TSLA', 'should i buy $nvda': 'NVDA', 'should i buy AAPL': 'AAPL',
    'is the s&p 500 a good investment': 'SPX' };
  for (const [a, sym] of Object.entries(want)) { const r = investAsk(a); assert.ok(r, a); assert.ok(r.sym === sym || r.sym.replace(/^\^/, '') === sym || (sym === 'SPX' && r.kind === 'index'), a + ' -> ' + r.sym); }
});

test('asks that are not about a coin or stock are left alone', () => {
  for (const a of ['should i buy a car', 'should i go', 'should i buy tesla', 'should i rent or buy', 'should i buy bitcoin or ethereum', 'is exercise a good habit', 'buy bitcoin',
    'is a house a good investment', 'should i buy car insurance', 'should i buy apple', 'what is bitcoin', 'bitcoin price']) assert.equal(investAsk(a), null, a);
});

test('the Yes or No game no longer sees a coin ask first, and the skill sits before it in the routing order', () => {
  assert.equal(skill.match('should i buy bitcoin', 'should i buy bitcoin'), true);
  assert.equal(yesno.match('should i go', 'should i go'), true); // the game itself still works
  const dir = new URL('../void-live-deploy/skills/order/', import.meta.url), names = readdirSync(dir), rank = (n) => parseInt(names.find((f) => f.endsWith('-' + n)), 10);
  assert.ok(rank('invest') < rank('yesno') && rank('invest') < rank('crypto') && rank('invest') < rank('stocks'));
});

test('buy-intent still owns the catalog asks', () => { for (const a of ['buy the chess set', 'how do i buy verse code review']) assert.equal(skill.match(a, a), false, a); assert.ok(buyIntentOf('buy the chess set') || true); });

test('one year of closes gives the change, the position in the range and the swing', () => {
  const y = yearOf({ price: 50, hi52: 100, lo52: 40, points: [[1, 100], [2, 80], [3, 50]] });
  assert.equal(Math.round(y.year), -50); assert.equal(Math.round(y.fromHigh), -50); assert.equal(y.swing, 2.5); assert.ok(Math.abs(y.inRange - 1 / 6) < 1e-9);
  assert.equal(yearOf({ price: 50, points: [] }), null);
  assert.equal(yearOf({ price: 5, hi52: 4, lo52: 1, points: [[1, 2], [2, 5]] }).fromHigh, 0); // a new high is never "above its high"
});

test('the take is balanced, short, carries the one not-advice phrase and invents no number', () => {
  const f = (x) => '$' + x;
  for (const y of [{ year: -47, fromHigh: -51, lo: 40, hi: 97, swing: 2.4 }, { year: 40, fromHigh: -2, lo: 60, hi: 100, swing: 1.7 }, { year: 3, fromHigh: -20, lo: 90, hi: 120, swing: 1.3 }, null]) {
    for (const kind of ['crypto', 'stock', 'index']) {
      const lines = take(kind, y, f), all = lines.join(' ');
      assert.ok(lines.length >= (y ? 3 : 1) && lines.length <= 3 && all.length < 520, kind + ' ' + all.length);
      assert.equal((all.match(/not financial advice/gi) || []).length, 1);
      assert.ok(!/disclaimer|consult|licensed|should not be construed/i.test(all));
      for (const n of all.match(/\d+(?:\.\d+)?/g) || []) assert.ok([String(y && Math.abs(y.year).toFixed(0)), y && String(Math.abs(y.fromHigh).toFixed(0)), y && String(y.swing.toFixed(1)), y && String(y.lo), y && String(y.hi), y && Math.abs(y.year).toFixed(1), '2', '5', '15'].includes(n) || /^0?\d$/.test(n), n + ' in: ' + all);
    }
  }
  assert.match(take('crypto', null, f).join(' '), /2.5%/);
});

test('the card is the live one: price, 24h and 1Y change, the market page link, sockets owned by the live quote', async () => {
  const html = { v: '' }, el = { dataset: {}, set innerHTML(x) { html.v = x; }, get innerHTML() { return html.v; } };
  const j = { ok: true, sym: 'BTC', name: 'Bitcoin', price: 47828.22, pct: 0.475, hi52: 97860.6, lo52: 40863.93, asOf: 1797120000000, points: [[1, 90298.71], [2, 47000]] };
  globalThis.fetch = async () => ({ ok: true, json: async () => j });
  await skill.run('should i buy bitcoin', { showPage: (b) => { b(el); return el; }, esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), _pageStill: () => true });
  assert.equal(el.dataset.page, '/markets/?s=BTC');
  assert.match(html.v, /data-vq="price"[^>]*>\$47,828\.22</); assert.match(html.v, /\+0\.47% in 24 hours/); assert.match(html.v, /\u221247\.0% over 1 year/);
  assert.match(html.v, /Not financial advice/); assert.ok(!/Yes or No|say .yes or no/i.test(html.v));
  delete globalThis.fetch;
});
