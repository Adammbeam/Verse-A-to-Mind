// /api/answer answers a coin, share or index price from the Markets page's own quote (lib/price-answer.js), before the cache and the
// model that used to say it could not; a source that is down is said, and asks that only look like prices stay with the rest of the engine
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { priceOf, priceWords, priceAnswer } from '../void-live-deploy/lib/price-answer.js';
import { worldAnswer } from '../void-live-deploy/lib/world-answer.js';
import { onRequestPost } from '../void-live-deploy/functions/api/answer.js';

const NOW = new Date('2026-12-02T18:00:00Z');
const BTC = { ok: true, sym: 'BTC', kind: 'crypto', name: 'Bitcoin', currency: 'USD', price: 59512.99, change: -108.59, pct: -0.1821, source: 'Yahoo Finance (unofficial)' };
const SPX = { ok: true, sym: 'SPX', kind: 'index', name: 'S&P 500', currency: 'USD', price: 7422.77, change: 18.57, pct: 0.2508, source: 'Stooq' };

test('the price asks it takes, and the ones it leaves alone', () => {
  for (const [a, sym] of [['bitcoin price', 'BTC'], ['price of bitcoin', 'BTC'], ["what's bitcoin price", 'BTC'], ['ethereum price', 'ETH'], ['how much is a bitcoin', 'BTC'],
    ['AAPL stock price', 'AAPL'], ['tesla stock price', 'TSLA'], ['s&p 500 today', 'SPX'], ['dow jones today', 'DJI'], ['doge price', 'DOGE']]) assert.equal(priceOf(a)?.r.sym, sym, a);
  assert.equal(priceOf('2 eth in usd').amount, 2);
  for (const a of ['what is bitcoin', 'beef stock', 'price of bitcoin in euros', 'apple price', 'weather in Chicago', '2+2', '']) assert.equal(priceOf(a), null, a);
});

test('the words carry the price, the move, the source and the delay', () => {
  assert.equal(priceWords({ amount: 1 }, BTC), 'Bitcoin (BTC): $59,512.99, −108.59 (−0.18%) from the last close. From Yahoo Finance (unofficial); prices can be delayed 15 minutes or more. Not advice.');
  assert.equal(priceWords({ amount: 1 }, SPX), 'S&P 500 (SPX): 7,422.77 points, +18.57 (+0.25%) from the last close. From Stooq; prices can be delayed 15 minutes or more. Not advice.');
  assert.match(priceWords({ amount: 2 }, BTC), /^2 Bitcoin \(BTC\) is about \$119,025\.98 \(\$59,512\.99 each\)/);
  assert.match(priceWords({ amount: 1 }, { ...BTC, stale: true }), /the last price saved/);
});

test('the reply asks the quote for the resolved symbol and links the Markets page', async () => {
  const asked = [];
  const a = await priceAnswer('bitcoin price', async (r) => { asked.push(r.sym); return BTC; }, { now: NOW });
  assert.deepEqual(asked, ['BTC']);
  assert.equal(a.route, 'skill'); assert.equal(a.skill, 'crypto'); assert.equal(a.page, '/markets/?s=BTC'); assert.equal(a.at, NOW.toISOString());
  assert.deepEqual(a.sources, [{ title: 'Verse Markets: Bitcoin', url: 'https://a-to-mind.com/markets/?s=BTC' }]);
  assert.equal((await priceAnswer('AAPL stock price', async () => ({ ...BTC, sym: 'AAPL', kind: 'stock', name: 'Apple Inc.' }))).skill, 'stocks');
  assert.equal(await priceAnswer('what is bitcoin', async () => { throw new Error('not asked'); }), null);
});

test('a price source that is down is said, never invented', async () => {
  const down = await priceAnswer('bitcoin price', async () => ({ ok: false, kind: 'none', say: 'No price for BTC from the free sources just now.' }));
  assert.equal(down.answer, null); assert.equal(down.note, 'No price for BTC from the free sources just now.');
  const thrown = await priceAnswer('bitcoin price', async () => { throw new Error('boom'); });
  assert.equal(thrown.answer, null); assert.match(thrown.note, /didn't answer/);
});

test('the world step hands a price ask to it, and /api/answer takes it before the cache and the model', async () => {
  const w = await worldAnswer('ethereum price', { fetch: async () => { throw new Error('no place lookup'); }, quote: async (r) => ({ ...BTC, sym: r.sym, name: 'Ethereum', price: 3000, change: 30, pct: 1 }), now: NOW });
  assert.equal(w.skill, 'crypto'); assert.match(w.answer, /^Ethereum \(ETH\): \$3,000\.00, \+30\.00 \(\+1\.00%\)/);
  const realFetch = globalThis.fetch, calls = [];
  globalThis.fetch = async (u) => { calls.push(String(u)); return new Response('', { status: 503 }); };
  try {
    const r = await (await onRequestPost({ request: new Request('https://a-to-mind.com/api/answer', { method: 'POST', body: JSON.stringify({ ask: 'bitcoin price' }) }), env: {}, waitUntil: () => {} })).json();
    assert.equal(r.skill, 'crypto'); assert.equal(r.answer, null); assert.match(r.note, /No price for BTC/);
    assert.ok(calls.length > 0 && calls.every((u) => /coingecko|yahoo|stooq/.test(u)), 'only the Markets price sources were asked');
  } finally { globalThis.fetch = realFetch; }
});
