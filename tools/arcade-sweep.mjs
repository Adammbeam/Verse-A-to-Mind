// Arcade sweep at 390x844: open each game, record works/crash/overlap, screenshot problems.
// Usage: node tools/arcade-sweep.mjs [--from <name>] [--only <name>]
// Uses local Chrome via playwright-core from the main checkout's node_modules.
import { mkdirSync } from 'node:fs';

const pw = await import('file:///C:/Users/adamm/void-loop/node_modules/playwright-core/index.mjs');
const { chromium } = pw;

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'C:/Users/adamm/AppData/Local/Temp/opencode/arcade-sweep';
mkdirSync(OUT, { recursive: true });

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

// full-page games from the arcade list (Chess..zorbleflux are stage cards; these are their pages where they exist)
const PAGES = [
  'speedway', 'climb', 'skyway', 'sky-guard', 'orbit-arena', 'baseball', 'bowling',
  'roguelike', 'snake', 'quick-hands', 'bulbglow', 'ridge-duel', 'patience',
  'starfall-stacks', 'starcode', 'comet-chase', 'verse', 'void-breaker', 'adventure',
  'orbit-catch', 'kaypro', 'dim-void', 'jrpg', 'merge-void', 'null-sweep', 'cubes', 'parlor'
].map((id) => ({ id, url: 'https://a-to-mind.com/games/' + id + '/' }));

// stage-card games (rendered on /arcade/?play=<id>)
const CARDS = ['chess', 'checkers', 'go', 'othello', 'connect4', 'tictactoe', 'mancala', 'battleship', 'monopoly', 'voidquest', 'poker', 'fireworks', 'aggravation', 'ringer', 'sorry', 'quiz', 'math', 'rps', 'reaction', 'typing', 'zorbleflux', 'debris-field', 'gap-glide'].map((id) => ({ id: 'card-' + id, url: 'https://a-to-mind.com/arcade/?play=' + id }));

const JOBS = [...PAGES, ...CARDS].filter((j) => !only || j.id === only || j.id === 'card-' + only);

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const results = [];

for (const job of JOBS) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e.message).slice(0, 120)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 120)); });
  let status = 'works';
  let detail = '';
  try {
    const resp = await page.goto(job.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    if (!resp || resp.status() >= 400) { status = 'crashes'; detail = 'HTTP ' + (resp ? resp.status() : 'no response'); }
    await page.waitForTimeout(2500);
    if (errors.length) { status = 'crashes'; detail = errors[0]; }
    // overlap check: visible elements with ids bar/hud/top/controls that intersect each other
    const overlaps = await page.evaluate(() => {
      const ids = ['bar', 'hud', 'top', 'score', 'controls'];
      const els = ids.map((id) => document.getElementById(id)).filter((e) => e && e.offsetParent !== null);
      const rects = els.map((e) => ({ id: e.id, el: e, r: e.getBoundingClientRect() }));
      const hits = [];
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
        // a parent and its child always intersect: only flag unrelated elements
        if (rects[i].el.contains(rects[j].el) || rects[j].el.contains(rects[i].el)) continue;
        const a = rects[i].r, b = rects[j].r;
        if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) hits.push(rects[i].id + '×' + rects[j].id);
      }
      // horizontal scroll at phone width
      const hscroll = document.documentElement.scrollWidth > window.innerWidth + 1;
      return { hits, hscroll, scrollW: document.documentElement.scrollWidth };
    });
    if (overlaps.hits.length || overlaps.hscroll) {
      status = 'overlaps';
      detail = [...overlaps.hits, overlaps.hscroll ? 'h-scroll ' + overlaps.scrollW + 'px' : ''].filter(Boolean).join(', ');
    }
    if (status !== 'works') await page.screenshot({ path: OUT + '/' + job.id + '.png', fullPage: false });
  } catch (e) {
    status = 'crashes'; detail = String(e.message).split('\n')[0].slice(0, 120);
    try { await page.screenshot({ path: OUT + '/' + job.id + '.png' }); } catch (_) {}
  }
  results.push({ id: job.id, status, detail });
  console.log(job.id.padEnd(14), status.padEnd(9), detail);
  await page.close();
}
await browser.close();
const bad = results.filter((r) => r.status !== 'works');
console.log('\nSweep: ' + results.length + ' games · ' + (results.length - bad.length) + ' works · ' + bad.filter((b) => b.status === 'crashes').length + ' crashes · ' + bad.filter((b) => b.status === 'overlaps').length + ' overlaps');
console.log('Screenshots: ' + OUT);
if (bad.length) console.log('Problems:\n' + bad.map((b) => '  ' + b.id + ': ' + b.status + (b.detail ? ' (' + b.detail + ')' : '')).join('\n'));
