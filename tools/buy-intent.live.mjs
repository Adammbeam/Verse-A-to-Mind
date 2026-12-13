// Re-runs the buyer phrasings against a live Verse in headless Chrome (BASE=https://a-to-mind.com): each is typed into the ask bar and the card
// that comes back is read, so "fixed" is only said from what a visitor sees. Prints pass or fail for each and the count; exit 1 under 18 of 20.
//   node tools/buy-intent.live.mjs [--shots dir]
import { readFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
const J = JSON.parse(readFileSync(new URL('./buy-intent.asks.json', import.meta.url), 'utf8'));
const base = process.env.BASE || 'https://a-to-mind.com';
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
if (shots) mkdirSync(shots, { recursive: true });
const TITLE = { cheapest: /cheapest first/i, store: /verse store/i, member: /membership/i, tip: /tip verse/i, hire: /hire verse/i, team: /join the team/i, named: null };
const DENY = /(do not|don't|cannot|can't) sell|no membership|not for sale/i;
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function ask(q, n) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage();
  try {
    await p.goto(base + '/', { waitUntil: 'networkidle' }).catch(() => {});
    await p.waitForTimeout(3000);
    await p.waitForSelector('#input', { timeout: 45000 });
    for (let k = 0; k < 3; k++) { // the bar is not always ready when the page is: type, check it took, else try again
      await p.click('#input'); await p.fill('#input', ''); await p.keyboard.type(q, { delay: 15 });
      if ((await p.inputValue('#input')) === q) break;
      await p.waitForTimeout(1500);
    }
    await p.keyboard.press('Enter');
    await p.waitForTimeout(8000);
    const r = await p.evaluate(() => {
      const cards = [...document.querySelectorAll('.thing, #ask-answers > *, .vpage')].filter((e) => e.getClientRects().length);
      const card = cards.find((e) => e.querySelector('a[href*="/store/#"]')) || null;
      // every visible answer card, whether or not it is a store card: a guard ask must still get a real answer
      const shown = cards.map((e) => e.innerText.replace(/\s+/g, ' ').trim()).filter((t) => t.length > 2);
      return { card: card ? card.innerText.replace(/\s+/g, ' ').trim().slice(0, 500) : '', hrefs: card ? [...card.querySelectorAll('a')].map((a) => a.getAttribute('href')) : [], shown: shown.join(' | ').slice(0, 500), any: document.body.innerText.replace(/\s+/g, ' ').slice(0, 300) };
    });
    if (shots && n != null) await p.screenshot({ path: shots + '/' + String(n).padStart(2, '0') + '.png' });
    return r;
  } catch (e) { return { card: '', hrefs: [], shown: '', any: String(e).slice(0, 120) }; } finally { await ctx.close(); }
}
let pass = 0; const fails = [];
// a few pages at a time: the starfield is heavy, and twenty at once starve each other
async function pool(items, fn, n = 4) { const out = new Array(items.length); let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } })); return out; }
const rows = await pool(J.buy, (x, i) => ask(x.ask, i + 1).then((r) => ({ x, r })));
for (const { x, r } of rows) {
  const t = TITLE[x.kind];
  const ok = !!r.card && (!t || t.test(r.card)) && /\$\d/.test(r.card) && /https:\/\/buy\.stripe\.com|checkout/.test(r.hrefs.join(' ')) && (!x.id || r.hrefs.includes('/store/#' + x.id)) && !DENY.test(r.card);
  console.log((ok ? 'PASS ' : 'FAIL ') + JSON.stringify(x.ask) + ' -> ' + (r.card || r.any).slice(0, 110) + (ok ? '' : ' hrefs=' + r.hrefs.join(',')));
  if (ok) pass++; else fails.push(x.ask);
}
console.log('live: ' + pass + ' of ' + J.buy.length + (fails.length ? ' (failed: ' + fails.join(' | ') + ')' : ''));
let held = 0, answered = 0; const silent = [];
const g = await pool(J.guards, (q) => ask(q).then((r) => ({ q, r })));
for (const { q, r } of g) {
  const hijacked = !!r.card && /\$\d/.test(r.card) && /Buy/.test(r.card) && !/store/i.test(q);
  const hasCard = !!(r.shown && r.shown.trim()); // a guard left alone must still get a non-empty answer card, never silence
  // ...and a useful one: the answer itself must not open with a refusal ("I cannot buy milk for you")
  const body = String(r.shown || '').replace(/^ASKED\s+/i, '').replace(new RegExp('^' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*', 'i'), '');
  const refused = /(?:^|[.!?]\s|ANSWER.{0,60}?)(?:I cannot|I can't|I can’t|I'm unable|I’m unable|I am unable|I won't|I will not|Sorry,? I)\b/i.test(body.slice(0, 400));
  console.log((hijacked ? 'HIJACKED ' : 'left alone ') + (hasCard ? (refused ? 'REFUSED ' : 'answered ') : 'SILENT ') + JSON.stringify(q) + ' -> ' + (r.shown || r.any || '').slice(0, 110));
  if (!hijacked) held++;
  if (hasCard && !refused) answered++; else silent.push(q + (refused ? ' (refusal)' : ''));
}
console.log('guards: ' + held + ' of ' + J.guards.length + ' left alone');
console.log('guards answered (non-empty, not a refusal): ' + answered + ' of ' + J.guards.length + (silent.length ? ' (silent: ' + silent.join(' | ') + ')' : ''));
await b.close();
process.exit(pass >= 18 && held === J.guards.length && answered === J.guards.length ? 0 : 1);
