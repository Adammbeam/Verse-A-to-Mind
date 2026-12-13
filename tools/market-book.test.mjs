// The Markets book (owner, 2026-12-13): price alerts, a portfolio and staking, on the device. The quotes below are real answers from a-to-mind.com/api/markets
// on 2026-12-13 (BTC 47,790 -0.56%, ETH 1,471.29 +0.93%, AAPL 338.65 -0.81%, SPX 7,066.17 +0.28%); the holdings are the arithmetic's own examples.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../void-live-deploy/lib/market-book.js';

const Q = { BTC: { price: 47790, pct: -0.5615870871216362 }, ETH: { price: 1471.29, pct: 0.931846008690173 }, AAPL: { price: 338.65, pct: -0.8142204069403849 } };
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, m }; };
const empty = () => B.load(mem());

test('an alert is checked, rings once at its price, and can be set again', () => {
  let { book, why } = B.addAlert(empty(), { sym: 'btc', dir: 'above', price: '48,000' }, 1000); assert.ok(!why);
  ({ book } = B.addAlert(book, { sym: 'ETH', dir: 'below', price: 1400 }, 1001));
  assert.deepEqual(book.alerts.map((a) => [a.sym, a.dir, a.price]), [['BTC', 'above', 48000], ['ETH', 'below', 1400]]);
  let c = B.checkAlerts(book, 'BTC', 47790, 2000); assert.equal(c.rung.length, 0); assert.equal(c.book, book);
  c = B.checkAlerts(book, 'BTC', 48000.01, 3000); assert.equal(c.rung.length, 1); assert.equal(c.rung[0].fired, 3000); assert.equal(c.book.alerts[0].fired, 3000);
  assert.equal(B.checkAlerts(c.book, 'BTC', 49000, 4000).rung.length, 0, 'rings once');
  assert.equal(B.checkAlerts(c.book, 'ETH', 1471.29, 5000).rung.length, 0, 'ETH is above its floor');
  assert.equal(B.checkAlerts(c.book, 'ETH', 1399.99, 5000).rung.length, 1);
  const again = B.rearm(c.book, c.book.alerts[0].id); assert.equal(again.alerts[0].fired, undefined); assert.equal(B.checkAlerts(again, 'BTC', 49000).rung.length, 1);
  assert.equal(Math.round(B.toGo(book.alerts[0], 47790) * 100) / 100, 0.44);
  assert.equal(Math.round(B.toGo(book.alerts[1], 1471.29) * 100) / 100, 4.85);
});

test('bad entries are refused with a plain reason and never stored', () => {
  const b = empty();
  for (const bad of [{ sym: '', dir: 'above', price: 1 }, { sym: 'BTC', dir: 'sideways', price: 1 }, { sym: 'BTC', dir: 'above', price: 0 }, { sym: 'BTC', dir: 'above', price: 'abc' }, { sym: 'BTC', dir: 'above', price: -5 }, { sym: 'BTC', dir: 'above', price: 1e13 }]) {
    const r = B.addAlert(b, bad); assert.ok(r.why, JSON.stringify(bad)); assert.equal(r.book, b);
  }
  const once = B.addAlert(b, { sym: 'BTC', dir: 'above', price: 50000 }).book;
  assert.ok(B.addAlert(once, { sym: 'btc', dir: 'above', price: '50000' }).why, 'the same alert twice');
  let many = b; for (let i = 1; i <= 40; i++) many = B.addAlert(many, { sym: 'BTC', dir: 'above', price: 1000 + i }).book;
  assert.equal(many.alerts.length, 40); assert.match(B.addAlert(many, { sym: 'BTC', dir: 'above', price: 5 }).why, /40 alerts/);
});

test('a holding is valued at the live quote, with gain against cost and today in money', () => {
  const v = B.valueOf({ sym: 'BTC', qty: 0.5, cost: 60000 }, Q.BTC);
  assert.equal(v.value, 23895); assert.equal(v.paid, 30000); assert.equal(v.gain, -6105); assert.equal(Math.round(v.gainPct * 100) / 100, -20.35);
  assert.equal(Math.round(v.day * 100) / 100, Math.round((23895 - 23895 / (1 + Q.BTC.pct / 100)) * 100) / 100); assert.ok(v.day < 0);
  const none = B.valueOf({ sym: 'BTC', qty: 1 }, null); assert.deepEqual([none.value, none.gain, none.day, none.perYear], [null, null, null, null]);
  const nocost = B.valueOf({ sym: 'AAPL', qty: 10 }, Q.AAPL); assert.equal(Math.round(nocost.value * 100) / 100, 3386.5); assert.equal(nocost.gain, null);
});

test('staking pays the typed rate on the staked part only, and no rate means no number', () => {
  const h = { sym: 'ETH', qty: 10, cost: 2000, staked: 8, apy: 3.1 };
  const v = B.valueOf(h, Q.ETH);
  assert.equal(Math.round(v.stakedValue * 100) / 100, 11770.32); assert.equal(Math.round(v.perYear * 1e6) / 1e6, 0.248); assert.equal(Math.round(v.perDay * 1e6) / 1e6, Math.round(0.248 / 365 * 1e6) / 1e6);
  assert.equal(Math.round(v.perYearValue * 100) / 100, Math.round(0.248 * 1471.29 * 100) / 100);
  assert.equal(B.valueOf({ ...h, apy: undefined }, Q.ETH).perYear, null);
  assert.equal(B.valueOf({ sym: 'ETH', qty: 10, apy: 3.1 }, Q.ETH).perYear, null, 'nothing staked');
  assert.equal(B.setHolding(empty(), { sym: 'ETH', qty: 5, staked: 9, apy: 3 }).book.holdings[0].staked, 5, 'cannot stake more than is held');
  assert.equal(B.setHolding(empty(), { sym: 'ETH', qty: 5, apy: 5000 }).book.holdings[0].apy, undefined, 'an impossible rate is dropped');
});

test('the portfolio adds up over the priced holdings and names the ones without a price', () => {
  let { book } = B.setHolding(empty(), { sym: 'BTC', qty: 0.5, cost: 60000 });
  ({ book } = B.setHolding(book, { sym: 'ETH', qty: 10, cost: 2000, staked: 8, apy: 3.1 }));
  ({ book } = B.setHolding(book, { sym: 'AAPL', qty: 10 }));
  ({ book } = B.setHolding(book, { sym: 'ZZZZ', qty: 3 }));
  const t = B.totals(book, Q);
  assert.equal(Math.round(t.value * 100) / 100, Math.round((23895 + 14712.9 + 3386.5) * 100) / 100);
  assert.deepEqual(t.missing, ['ZZZZ']); assert.equal(t.paid, 30000 + 20000);
  assert.equal(Math.round(t.gain * 100) / 100, Math.round((23895 + 14712.9 - 50000) * 100) / 100);
  assert.ok(t.day != null && t.staked > 0 && t.perYearValue > 0);
  const s = B.shares(book, Q); assert.equal(s[0].sym, 'BTC'); assert.ok(Math.abs(s.reduce((a, r) => a + r.share, 0) - 100) < 1e-9);
  assert.equal(B.setHolding(book, { sym: 'btc', qty: 1 }).book.holdings.filter((h) => h.sym === 'BTC').length, 1, 'one row per symbol');
  assert.equal(B.totals(empty(), Q).value, 0); assert.equal(B.totals(empty(), Q).gain, null);
});

test('the book keeps on the device, survives damage, and moves as a CSV', () => {
  const store = mem(); let { book } = B.setHolding(empty(), { sym: 'ETH', qty: 10, cost: 2000, staked: 8, apy: 3.1 });
  book = B.addAlert(book, { sym: 'BTC', dir: 'below', price: 40000 }, 5).book; assert.ok(B.save(store, book));
  assert.deepEqual(B.load(store), book);
  store.setItem(B.KEY, '{not json'); assert.deepEqual(B.load(store), { alerts: [], holdings: [] });
  store.setItem(B.KEY, JSON.stringify({ alerts: [{ sym: 'BTC', dir: 'up', price: 1 }, null], holdings: [{ sym: 'X', qty: -1 }, 7] })); assert.deepEqual(B.load(store), { alerts: [], holdings: [] });
  assert.deepEqual(B.fromCsv(B.toCsv(book)).holdings, book.holdings);
  assert.equal(B.toCsv(book), 'symbol,amount,cost per unit,staked,apy percent\nETH,10,2000,8,3.1\n');
  assert.deepEqual(B.fromCsv('symbol,amount\nbtc,0.25\nnonsense\n,5\n').holdings, [{ sym: 'BTC', qty: 0.25 }]);
  assert.equal(B.save({ setItem() { throw new Error('full'); } }, book), false);
});
