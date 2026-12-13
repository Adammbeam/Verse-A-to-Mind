// Re-runs the Markets book against a live Verse in headless Chrome (BASE=https://a-to-mind.com): an alert that must ring, one that waits, a holding with staking priced
// from the live quote (checked against Coinbase's own ticker), and the book still there after a reload. Prints PASS or FAIL per check; exit 1 on any fail.
//   node tools/market-book.live.mjs [--shots dir]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
const base = process.env.BASE || 'https://a-to-mind.com';
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const shots = arg('--shots', ''); if (shots) mkdirSync(shots, { recursive: true });
let bad = 0; const say = (ok, msg) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const num = (s) => parseFloat(String(s).replace(/[^0-9.]/g, ''));
const rr = await fetch('https://api.exchange.coinbase.com/products/BTC-USD/ticker'); if (!rr.ok) throw new Error('Coinbase HTTP ' + rr.status);
const ref = num((await rr.json()).price);
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1000, height: 1600 } }), p = await ctx.newPage(), errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
const open = async () => { await p.goto(base + '/markets/?s=BTC', { waitUntil: 'load' }); await p.waitForSelector('#book input[name=asym]', { timeout: 60000 }); await p.waitForTimeout(1500); };
const fill = async (n, v) => { await p.fill('#book input[name=' + n + ']', v); };
await open();
await fill('asym', 'BTC'); await fill('aprice', String(Math.round(ref * 0.5))); await p.selectOption('#book select', 'below'); await p.click('text=Set alert');
await fill('aprice', String(Math.round(ref * 0.5))); await p.selectOption('#book select', 'above'); await p.click('text=Set alert'); // the one that rings is set last, so its notice is the one left on the page
await p.waitForTimeout(6000);
const al = await p.$$eval('#alerts li', (l) => l.map((x) => x.innerText.replace(/\s+/g, ' ')));
say(al.length === 2, 'two alerts listed: ' + JSON.stringify(al));
say(al.some((t) => /at or above/.test(t) && /Rang/.test(t)), 'the alert already past its price rang');
say(al.some((t) => /at or below/.test(t) && /\d+(\.\d+)?% to go/.test(t)), 'the waiting alert says how far it has to go');
const note = await p.$eval('#book p.note', (n) => n.textContent); say(/^BTC is at or above [\d,.]+ \(now [\d,.]+\)/.test(note), 'the ring is said on the page: ' + note);
await fill('hsym', 'BTC'); await fill('hqty', '0.5'); await fill('hcost', '60000'); await fill('hstk', '0.25'); await fill('hapy', '4'); await p.click('text=Save holding'); await p.waitForTimeout(5000);
const hold = await p.$eval('#holdings li', (l) => l.innerText.replace(/\s+/g, ' ')), total = await p.$eval('#bookTotal', (t) => t.innerText.replace(/\s+/g, ' '));
const val = num(hold.split(' a day ')[1].match(/[\d,]+\.\d\d/)[0]);
say(Math.abs(val / (0.5 * ref) - 1) < 0.01, 'the holding is worth ' + val + ' against 0.5 x Coinbase ' + ref);
say(/Staked 0\.25 at 4% a year \u00b7 about 0\.01 BTC a year/.test(hold), 'staking: ' + (hold.match(/Staked[^$]*/) || ['missing'])[0].trim());
say(/[\d,]+\.\d\d/.test(total) && /today/.test(total) && /all time/.test(total) && /staking pays about/.test(total), 'the total: ' + total);
if (shots) await p.screenshot({ path: shots + '/book-1.png', fullPage: false });
await open(); say((await p.$$('#alerts li')).length === 2 && (await p.$$('#holdings li')).length === 1, 'the book is still there after a reload');
await p.click('#holdings li button[aria-label^=Remove]'); await p.click('#alerts li button[aria-label^="Remove the"]'); await p.waitForTimeout(500);
say((await p.$$('#holdings li')).length === 0 && (await p.$$('#alerts li')).length === 1, 'a holding and an alert are removed');
say(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs[0] : ''));
await b.close(); process.exit(bad ? 1 : 0);
