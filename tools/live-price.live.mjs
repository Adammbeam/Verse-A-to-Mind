// Re-runs the live price card against a live Verse in headless Chrome (BASE=https://a-to-mind.com): each coin ask is typed into the ask bar, the card is read,
// the price is checked against Coinbase's own ticker, watched for 30 s while it moves, and the sockets are counted when the card goes. So "live" is said only from
// what a visitor sees. Prints pass or fail per check; exit 1 on any fail.
//   node tools/live-price.live.mjs [--shots dir] [--watch seconds] [--asks "bitcoin price,eth price"] [--invest "should i buy bitcoin,..."]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
const base = process.env.BASE || 'https://a-to-mind.com';
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const shots = arg('--shots', ''), watch = +arg('--watch', 30), asks = arg('--asks', 'bitcoin price,eth price').split(',').map((s) => s.trim()).filter(Boolean);
if (shots) mkdirSync(shots, { recursive: true });
const REF = { 'bitcoin price': 'BTC-USD', 'eth price': 'ETH-USD', 'solana price': 'SOL-USD' };
let bad = 0; const say = (ok, msg) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function open() {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 1100 } }), p = await ctx.newPage();
  await p.addInitScript(() => { const W = window.WebSocket; window.__ws = []; window.WebSocket = function (...a) { const s = new W(...a); window.__ws.push(s); return s; }; window.WebSocket.prototype = W.prototype; Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); });
  await p.goto(base + '/', { waitUntil: 'load' }); await p.waitForTimeout(3000); await p.waitForSelector('#input', { timeout: 45000 });
  return p;
}
async function ask(p, q) {
  for (let k = 0; k < 3; k++) { await p.click('#input'); await p.fill('#input', ''); await p.keyboard.type(q, { delay: 15 }); if ((await p.inputValue('#input')) === q) break; await p.waitForTimeout(1500); }
  await p.keyboard.press('Enter'); await p.waitForTimeout(7000);
}
const card = (p) => p.evaluate(() => {
  const c = [...document.querySelectorAll('.vpage')].filter((e) => e.getClientRects().length).pop(); if (!c) return null;
  const t = (k) => { const n = c.querySelector('[data-vq="' + k + '"]'); return n ? n.textContent.trim() : ''; }, line = c.querySelector('.vq-art path.line');
  const chg = c.querySelector('[data-vq="chg"]'), col = chg ? getComputedStyle(chg).color.match(/\d+/g).map(Number) : null;
  return { price: t('price'), chg: t('chg'), time: t('time'), src: t('src'), col, spark: line ? (line.getAttribute('d').match(/L/g) || []).length + 1 : 0, foot: (c.querySelector('.vc-num') || {}).textContent || '', plate: (c.querySelector('.vc-pt') || {}).textContent || '', live: c.dataset.liveQuote || '', ws: (window.__ws || []).filter((s) => s.readyState === 1).length };
});
const num = (s) => parseFloat(String(s).replace(/[^0-9.]/g, ''));
for (const [i, q] of asks.entries()) {
  const p = await open(); await ask(p, q);
  const c0 = await card(p); say(!!c0 && !!c0.live, q + ': a live card (' + (c0 ? c0.price : 'no card') + ')'); if (!c0) { await p.context().close(); continue; }
  if (shots) await p.screenshot({ path: shots + '/' + String(i + 1).padStart(2, '0') + '-' + q.replace(/\W+/g, '-') + '.png' });
  const ref = REF[q]; if (ref) {
    const rr = await fetch('https://api.exchange.coinbase.com/products/' + ref + '/ticker'); if (!rr.ok) throw new Error('Coinbase HTTP ' + rr.status); const r = await rr.json(), d = Math.abs(num(c0.price) / num(r.price) - 1) * 100; say(d < 0.5, q + ': ' + c0.price + ' against Coinbase ' + r.price + ' (' + d.toFixed(3) + '% apart)'); } // void-review: ok: one Coinbase read per ask
  const seen = new Set([c0.price]); let last = c0;
  for (let s = 0; s < watch; s += 2) { await p.waitForTimeout(2000); last = await card(p); if (last) seen.add(last.price); }
  say(seen.size >= 2, q + ': the number moved ' + (seen.size - 1) + ' times in ' + watch + ' s (' + [...seen].slice(0, 6).join(' ') + ')');
  const up = /^\u25b2/.test(last.chg), down = /^\u25bc/.test(last.chg), [r, g] = last.col || [0, 0];
  say((up && g > r) || (down && r > g), q + ': 24h change "' + last.chg + '" is coloured ' + (g > r ? 'green' : 'red'));
  say(last.spark >= 20, q + ': the art box is a sparkline of ' + last.spark + ' points'); say(/updated \d/.test(last.time), q + ': "' + last.time + '"');
  say(/live \d/i.test(last.foot) && !/tested/i.test(last.foot), q + ': footer "' + last.foot + '"'); say(/H\s*[\d,.]+\s*L\s*[\d,.]+\s*V/.test(last.plate), q + ': plate "' + last.plate + '"');
  say(last.ws >= 1, q + ': ' + last.ws + ' socket open while the card is up');
  if (shots) await p.screenshot({ path: shots + '/' + String(i + 1).padStart(2, '0') + '-' + q.replace(/\W+/g, '-') + '-after.png' });
  await ask(p, 'what time is it'); await p.waitForTimeout(7000);
  const open_ = await p.evaluate(() => (window.__ws || []).filter((s) => s.readyState < 2).length); say(open_ === 0, q + ': after the card is gone ' + open_ + ' sockets still open');
  await p.context().close();
}
// investment asks (CR: "should I buy bitcoin" is not the Yes or No game): the live price, the 24h and 1 year change, a take, one short not-advice phrase
for (const q of arg('--invest', 'should i buy bitcoin,is bitcoin a good investment now,is it a good time to buy ethereum').split(',').map((s) => s.trim()).filter(Boolean)) {
  const p = await open(); await ask(p, q);
  const t = await p.evaluate(() => { const c = [...document.querySelectorAll('.vpage')].filter((e) => e.getClientRects().length).pop(); return c ? { text: c.innerText, live: c.dataset.liveQuote || '', price: (c.querySelector('[data-vq="price"]') || {}).textContent || '', ws: (window.__ws || []).filter((s) => s.readyState < 2).length } : null; });
  say(!!t && !/yes or no|say .yes or no/i.test(t.text), q + ': not the Yes or No game');
  if (!t) { await p.context().close(); continue; }
  say(!!t.live && /^\$[\d,]+/.test(t.price.trim()), q + ': live price ' + t.price.trim());
  const ref = /ethereum|eth/.test(q) ? 'ETH-USD' : 'BTC-USD', rr = await fetch('https://api.exchange.coinbase.com/products/' + ref + '/ticker'); if (!rr.ok) throw new Error('Coinbase HTTP ' + rr.status); const r = await rr.json(), d = Math.abs(num(t.price) / num(r.price) - 1) * 100; // void-review: ok: one Coinbase read per ask
  say(d < 0.5, q + ': ' + t.price.trim() + ' against Coinbase ' + r.price + ' (' + d.toFixed(3) + '% apart)');
  say(/[\u25b2\u25bc].*\([+\u2212-][\d.]+%\)\s*\u00b7\s*24h/.test(t.text), q + ': 24h change shown (' + ((t.text.match(/[\u25b2\u25bc][^\n]*24h/) || ['missing'])[0]) + ')');
  say(/[+\u2212-]\d+\.\d%\s+over 1 year/i.test(t.text), q + ': 1 year change ' + ((t.text.match(/[+\u2212-]\d+\.\d%\s+over 1 year/i) || ['missing'])[0]));
  say(/size:/i.test(t.text) && (t.text.match(/not financial advice/gi) || []).length === 1, q + ': a take on size with one "not financial advice"');
  if (shots) await p.screenshot({ path: shots + '/invest-' + q.replace(/\W+/g, '-') + '.png' });
  await ask(p, 'what time is it'); await p.waitForTimeout(7000);
  const o = await p.evaluate(() => (window.__ws || []).filter((s) => s.readyState < 2).length); say(o === 0, q + ': after the card is gone ' + o + ' sockets still open');
  await p.context().close();
}
await b.close(); process.exit(bad ? 1 : 0);
