// Print the bounding boxes of the top controls at 390x844 for one page.
// Usage: node tools/local-rects.mjs /games/merge-void/
const pw = await import('file:///C:/Users/adamm/void-loop/node_modules/playwright-core/index.mjs');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const p = process.argv[2];
const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto('http://127.0.0.1:8765' + p, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1000);
const rows = await page.evaluate(() => {
  const els = [...document.querySelectorAll('#bar *, #hud, #hud > *, #top, #top > *')].filter((e) => e.offsetParent !== null);
  return els.map((e) => {
    const r = e.getBoundingClientRect();
    return { id: e.id || e.tagName + ':' + e.textContent.trim().slice(0, 10), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), pos: getComputedStyle(e).position };
  });
});
console.table(rows);
await browser.close();
