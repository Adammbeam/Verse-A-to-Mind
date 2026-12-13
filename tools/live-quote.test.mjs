// lib/live-quote.js: the ticks a coin's price card is made of, the feed ladder (Coinbase socket, Kraken socket, polling) and what it does when a feed is silent,
// refused or gone. Sockets and fetch are fakes; nothing leaves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { productOf, parseCoinbase, parseKraken, applyTick, addPoint, mergePoints, sparkPath, startFeed, history } from '../void-live-deploy/lib/live-quote.js';

const CB = { type: 'ticker', product_id: 'BTC-USD', price: '47916.78', open_24h: '47993.9', high_24h: '48720.72', low_24h: '47371.53', volume_24h: '5455.96', time: '2026-12-13T21:17:02.530739Z' };
const KR = { channel: 'ticker', type: 'update', data: [{ symbol: 'BTC/USD', last: 47918.3, change: 81.9, high: 48700, low: 47376.4, volume: 2590.3, timestamp: '2026-12-13T21:17:03.304968Z' }] };

test('the products a coin can stream as, and the ticks both sockets send', () => {
  assert.equal(productOf('BTC'), 'BTC-USD'); assert.equal(productOf('ETH', 'eur'), 'ETH-EUR'); assert.equal(productOf('BTC', 'inr'), ''); assert.equal(productOf('NOPE'), '');
  assert.deepEqual(parseCoinbase(CB, 'BTC-USD'), { price: 47916.78, open: 47993.9, high: 48720.72, low: 47371.53, vol: 5455.96, at: Date.parse('2026-12-13T21:17:02.530Z') });
  assert.equal(parseCoinbase(CB, 'ETH-USD'), null); assert.equal(parseCoinbase({ type: 'subscriptions' }, 'BTC-USD'), null); assert.equal(parseCoinbase({ ...CB, price: '0' }, 'BTC-USD'), null);
  const k = parseKraken(KR, 'BTC/USD'); assert.equal(k.price, 47918.3); assert.ok(Math.abs(k.open - 47836.4) < 1e-6); assert.equal(parseKraken({ channel: 'heartbeat' }, 'BTC/USD'), null);
});

test('a tick moves the price, says which way, and works the 24h change from the feed\'s own 24h open', () => {
  let s = applyTick({ price: null, open: null }, { price: 100, open: 98, high: 101, low: 97, vol: 5, at: 1 });
  assert.equal(s.dir, 0); assert.equal(s.chg, 2); assert.ok(Math.abs(s.pct - 2.0408) < 1e-3);
  s = applyTick(s, { price: 99.5, at: 2 }); assert.equal(s.dir, -1); assert.equal(s.open, 98); assert.equal(s.high, 101); assert.ok(s.chg === 1.5);
  s = applyTick(s, { price: 103, at: 3 }); assert.equal(s.dir, 1); assert.equal(s.high, 103, 'a price past the high raises it');
  assert.equal(applyTick(s, { price: NaN }), s); assert.equal(applyTick(s, null), s);
});

test('the series: a point every 15 s, the last one moved between, 25 hours kept, history under the ticks', () => {
  let p = addPoint([], 1000, 5); p = addPoint(p, 5000, 6); assert.deepEqual(p, [[1000, 6]]); p = addPoint(p, 20000, 7); assert.deepEqual(p, [[1000, 6], [20000, 7]]);
  assert.equal(addPoint([[0, 1], [26 * 3600e3, 2]], 26 * 3600e3 + 20000, 3).length, 2, 'the point more than 25 hours old goes');
  assert.deepEqual(mergePoints([[1, 1], [2, 2]], [[2, 9], [3, 3]]), [[1, 1], [2, 2], [3, 3]]);
  assert.equal(sparkPath([[1, 1]]), null);
  const g = sparkPath([[0, 10], [10, 20], [20, 15]], 12); assert.ok(g.line.startsWith('M12.0 ') && g.guide.startsWith('M0 ') && g.x === (12 + 496) / 520 * 100 && g.y > 0 && g.y < 100);
});

// a socket that says what it is given, and that its owner closed it
class FakeWS {
  static all = [];
  constructor(url) { this.url = url; this.sent = []; this.closed = false; FakeWS.all.push(this); }
  send(m) { this.sent.push(JSON.parse(m)); } close() { this.closed = true; }
  say(m) { this.onmessage({ data: JSON.stringify(m) }); }
}
const clock = () => { const q = []; let t = 0; return { set: (fn, d) => { const h = { fn, at: t + d }; q.push(h); return h; }, clear: (h) => { const i = q.indexOf(h); if (i >= 0) q.splice(i, 1); }, tick: (ms) => { t += ms; for (const h of q.filter((x) => x.at <= t)) { q.splice(q.indexOf(h), 1); h.fn(); } } }; };

test('startFeed: Coinbase streams; a socket the card outlives is closed; a card that is gone closes it on the next tick', () => {
  FakeWS.all = []; const c = clock(), got = [], names = []; let here = true;
  const stop = startFeed({ sym: 'BTC', vs: 'usd', WS: FakeWS, f: null, set: c.set, clear: c.clear, still: () => here, emit: (t) => got.push(t.price), source: (n) => names.push(n) });
  const ws = FakeWS.all[0]; assert.equal(ws.url, 'wss://ws-feed.exchange.coinbase.com'); ws.onopen();
  assert.deepEqual(ws.sent[0], { type: 'subscribe', product_ids: ['BTC-USD'], channels: ['ticker'] });
  ws.say({ type: 'subscriptions' }); ws.say(CB); ws.say({ ...CB, price: '47920.01' }); assert.deepEqual(got, [47916.78, 47920.01]); assert.deepEqual(names, ['Coinbase']);
  here = false; ws.say({ ...CB, price: '1' }); assert.equal(ws.closed, true, 'the card is gone: the socket closes'); assert.deepEqual(got, [47916.78, 47920.01]);
  stop();
});

test('startFeed: a refusal, a silent socket and a dropped one each move to the next feed; a dropped one reconnects first', () => {
  FakeWS.all = []; const c = clock(), names = [], got = [];
  startFeed({ sym: 'BTC', vs: 'usd', WS: FakeWS, f: null, set: c.set, clear: c.clear, emit: (t) => got.push(t.price), source: (n) => names.push(n) });
  FakeWS.all[0].onopen(); FakeWS.all[0].say({ type: 'error', message: 'Failed to subscribe' });
  assert.deepEqual(names, ['Coinbase', 'Kraken']); assert.equal(FakeWS.all[0].closed, true); assert.equal(FakeWS.all[1].url, 'wss://ws.kraken.com/v2');
  FakeWS.all[1].onopen(); assert.deepEqual(FakeWS.all[1].sent[0], { method: 'subscribe', params: { channel: 'ticker', symbol: ['BTC/USD'] } });
  FakeWS.all[1].say(KR); assert.deepEqual(got, [47918.3]);
  FakeWS.all[1].onclose(); c.tick(1500); assert.equal(FakeWS.all.length, 3, 'a feed that was live is asked again before it is given up'); assert.equal(FakeWS.all[2].url, 'wss://ws.kraken.com/v2');
  FakeWS.all[2].onopen(); assert.equal(names.length, 2, 'the reconnect is not a new source');
  c.tick(10000); assert.equal(names.at(-1), null, 'no REST given, nothing left: the card is told every feed failed');
});

test('startFeed: with no socket the polling feeds carry it, and a share or an index has Verse\'s quote alone', async () => {
  const urls = [], f = async (u) => { urls.push(u); return { ok: true, json: async () => (/ticker/.test(u) ? { price: '47900.5', time: '2026-12-13T21:00:00Z' } : /stats/.test(u) ? { open: '47000', high: '48000', low: '46900', volume: '12' } : { ok: true, price: 190.5, prev: 189, dayHigh: 191, dayLow: 188, volume: 1000, asOf: 5, points: [[1, 2]] }) }; };
  const c = clock(), got = [], names = [];
  startFeed({ sym: 'BTC', vs: 'usd', WS: null, f, set: c.set, clear: c.clear, emit: (t) => got.push(t), source: (n, p) => names.push([n, p]) });
  await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
  assert.deepEqual(names[0], ['Coinbase', 'every 4 seconds']); assert.equal(got[0].price, 47900.5); assert.equal(got[0].open, 47000);
  assert.ok(urls[0].startsWith('https://api.exchange.coinbase.com/products/BTC-USD/'), urls.join());
  const u2 = [], g = [];
  startFeed({ sym: 'AAPL', kind: 'stock', WS: FakeWS, f: async (u) => { u2.push(u); return f(u); }, set: c.set, clear: c.clear, emit: (t) => g.push(t), source: () => {} });
  await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
  assert.deepEqual(u2, ['/api/markets?s=AAPL&r=1d']); assert.equal(g[0].price, 190.5); assert.equal(g[0].open, 189); assert.deepEqual(g[0].points, [[1, 2]]);
});

test('history: Coinbase\'s 5-minute closes for a coin it lists, Verse\'s one-day chart for the rest, nothing when both fail', async () => {
  const rows = [[1200, 1, 2, 1, 1.5, 3], [900, 1, 2, 1, 1.2, 3]];
  assert.deepEqual(await history('BTC', 'usd', 'crypto', async () => ({ ok: true, json: async () => rows })), [[900000, 1.2], [1200000, 1.5]]);
  assert.deepEqual(await history('AAPL', 'usd', 'stock', async (u) => ({ ok: true, json: async () => ({ ok: true, points: [[1, 5]] }) })), [[1, 5]]);
  assert.deepEqual(await history('BTC', 'usd', 'crypto', async () => { throw new Error('offline'); }), []);
});
