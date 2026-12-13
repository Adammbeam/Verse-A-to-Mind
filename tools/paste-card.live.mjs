// Re-runs long pastes against a live Verse in headless Chrome (BASE=https://a-to-mind.com): each sample is pasted into the ask bar and sent; the card must
// keep the paste clean: its heading ends at a sentence or a word with an ellipsis, no line mark (a return arrow) shows, the reading says each sentence once and
// in the order it was written. Prints PASS or FAIL per check; exit 1 on any fail.   node tools/paste-card.live.mjs [--shots dir] [name]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { SAMPLES } from './paste-card.test.mjs';
import { unitsOf } from '../void-live-deploy/lib/paste-read.js';
const base = process.env.BASE || 'https://a-to-mind.com';
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const shots = arg('--shots', ''); if (shots) mkdirSync(shots, { recursive: true });
let bad = 0; const say = (ok, msg) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const [name, text] of Object.entries(SAMPLES)) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 1100 } }), p = await ctx.newPage();
  await p.goto(base + '/', { waitUntil: 'load' }); await p.waitForSelector('#input', { timeout: 60000 }); await p.waitForTimeout(2500); await p.click('#input');
  await p.evaluate((t) => { const i = document.querySelector('#input'), dt = new DataTransfer(); dt.setData('text', t); i.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, text);
  await p.keyboard.press('Enter'); await p.waitForTimeout(12000);
  const c = await p.evaluate(() => { const e = [...document.querySelectorAll('.vpage')].filter((x) => x.getClientRects().length).pop(); if (!e) return null; const h = e.querySelector('h2'), a = e.querySelector('.vc-asked-q'); return { head: h ? h.textContent.trim() : '', asked: a ? a.innerText : '', text: e.innerText }; });
  if (!c) { say(false, name + ': a card'); await ctx.close(); continue; }
  say(/[.!?\u2026]$/.test(c.head), name + ': heading "' + c.head + '" ends at a sentence or a word with an ellipsis');
  say(!/\u23ce/.test(c.text), name + ': no line mark shows'); say(c.asked.split('\n').length >= text.split('\n').filter(Boolean).length, name + ': the asked chip keeps the paste\'s lines');
  const ans = c.text.split('ANSWER')[1] || '', us = unitsOf(text).filter((u) => u.length > 25), said = us.filter((u) => ans.includes(u));
  say(us.every((u) => ans.split(u).length <= 2), name + ': each sentence is said once in the reading (' + said.length + ' of ' + us.length + ' shown)');
  const at = said.map((u) => ans.indexOf(u)); say(at.every((x, i) => i === 0 || x > at[i - 1]), name + ': the reading keeps the order it was written in');
  if (shots) await p.screenshot({ path: shots + '/paste-' + name + '.png' });
  await ctx.close();
}
await b.close(); process.exit(bad ? 1 : 0);
