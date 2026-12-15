// Local phone-overlap check: serves the worktree's void-live-deploy and measures
// the top-bar controls at 390x844 before/after a layout fix.
// Usage: node tools/local-overlap.mjs <path> [<path> ...]
const pw = await import('file:///C:/Users/adamm/void-loop/node_modules/playwright-core/index.mjs');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const paths = process.argv.slice(2);
const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
for (const p of paths) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 100)));
  await page.goto('http://127.0.0.1:8765' + p, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForTimeout(1200);
  const res = await page.evaluate(() => {
    const els = [...document.querySelectorAll('#bar button, #bar a, #hud > *, #hud, #top > *')].filter((e) => e.offsetParent !== null);
    const rects = els.map((e) => ({ id: e.id || e.textContent.trim().slice(0, 12), r: e.getBoundingClientRect() }));
    const hits = [];
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
      const a = rects[i].r, b = rects[j].r;
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) hits.push(rects[i].id + ' x ' + rects[j].id);
    }
    return { hits, hscroll: document.documentElement.scrollWidth > innerWidth + 1, n: els.length };
  });
  console.log(p.padEnd(24), 'overlaps:', res.hits.length ? res.hits.join(', ') : 'none', '| h-scroll:', res.hscroll, '| checked', res.n, 'controls', errors.length ? '| ERRORS: ' + errors[0] : '');
  await page.close();
}
await browser.close();
