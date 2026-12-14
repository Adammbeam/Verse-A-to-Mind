// Two real-browser plays through the pages' own readouts: Beacon Keeper from the first room to 100 of 100, and Comet Chase level 1 cleared by an
// autopilot that steers only with window.cometChase. Beam wrote the first bot test for each (cr/beam/beacon-state, cr/beam/comet-bot); this
// version runs on today's pages. node --test tools/browser-readouts.test.mjs. BROWSER_READOUTS_SITE=https://a-to-mind.com tests the live site;
// BROWSER_READOUTS_SHOTS=<dir> keeps screenshots. Skips itself where there is no Chrome.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'void-live-deploy');
const LIVE = (process.env.BROWSER_READOUTS_SITE || '').replace(/\/+$/, ''), SHOTS = process.env.BROWSER_READOUTS_SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const exe = [process.env.VOID_TEST_BROWSER, process.env.CHROME_PATH, '/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find((p) => p && fs.existsSync(p));
const T = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = LIVE || !exe ? null : http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(root, p.endsWith('/') ? p + 'index.html' : p);
  if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
});
if (server) { server.listen(0); await new Promise((r) => server.once('listening', r)); }
const base = LIVE || (server ? 'http://127.0.0.1:' + server.address().port : '');
const browser = exe ? await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--disable-dev-shm-usage'] }) : null;
test.after(async () => { if (browser) await browser.close(); if (server) server.close(); });
const VIEW = { 390: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, 1280: { viewport: { width: 1280, height: 800 } } };
async function open(size, url) {
  const ctx = await browser.newContext(VIEW[size]), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  if (!LIVE) await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await page.goto(base + url); return { ctx, page, errors };
}
const shot = (page, name) => (SHOTS ? page.screenshot({ path: path.join(SHOTS, name + '.png') }) : null);

// breadth-first to the nearest grain, avoiding lanes next to a hunting wisp. It runs inside the page and sees only window.cometChase.state.
const autopilot = ({ seed, maxSteps }) => {
  const toward = (s) => {
    const w = s.maze[0].length, h = s.maze.length, sx = Math.round(s.comet.x), sy = Math.round(s.comet.y), home = sx + ',' + sy;
    const bad = new Set(s.wisps.filter((x) => x.mode === 'out').flatMap((x) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]].map(([a, b]) => (((Math.round(x.x) + a) % w + w) % w) + ',' + (Math.round(x.y) + b))));
    const at = (x, y) => (y < 0 || y >= h ? '#' : s.maze[y][((x % w) + w) % w]);
    const prev = new Map([[home, null]]), q = [[sx, sy]], D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i], k = x + ',' + y;
      if ((at(x, y) === '.' || at(x, y) === 'o') && k !== home) { let c = k; while (prev.get(c)[0] !== home) c = prev.get(c)[0]; return prev.get(c)[1]; }
      for (const [d, [dx, dy]] of Object.entries(D)) { const nx = ((x + dx) % w + w) % w, ny = y + dy, nk = nx + ',' + ny; if ('#-G'.includes(at(nx, ny)) || prev.has(nk) || bad.has(nk)) continue; prev.set(nk, [k, d]); q.push([nx, ny]); }
    }
    return s.comet.want;
  };
  const c = window.cometChase; c.newGame({ seed, mode: 'classic', daily: false });
  let s = c.state, steps = 0;
  while (s.level === 1 && s.phase !== 'over' && steps++ < maxSteps) {
    // a hunting wisp two lanes away is sent home with a Nova Burst (it is on every run); otherwise head for the nearest grain
    if (s.bursts > 0 && s.wisps.some((x) => x.mode === 'out' && Math.abs(x.x - s.comet.x) + Math.abs(x.y - s.comet.y) < 3)) c.burst();
    if (Math.abs(s.comet.x - Math.round(s.comet.x)) + Math.abs(s.comet.y - Math.round(s.comet.y)) < 0.2) c.input(toward(s));
    s = c.step(2);
  }
  return { level: s.level, phase: s.phase, lives: s.lives, score: s.score, dustLeft: s.dustLeft, steps };
};

const SKIP = exe ? false : 'no Chrome here';
for (const size of [390, 1280]) {
  test('Beacon Keeper reaches 100 of 100 in a real browser through window.beaconKeeper, at ' + size + ' wide', { skip: SKIP }, async () => {
    const { ctx, page, errors } = await open(size, '/games/kaypro/?seed=3');
    await page.waitForFunction(() => !!window.beaconKeeper, null, { timeout: 15000 });
    const send = (l) => page.evaluate((x) => window.beaconKeeper.send(x), l);
    const st = () => page.evaluate(() => window.beaconKeeper.state);
    const first = await st(); assert.equal(first.title, 'Beacon Keeper'); assert.equal(first.score, 0); assert.equal(first.max, 100); assert.equal(first.won, false);
    for (const l of ['s', 'take cloth', 'n', 'e', 'take tin', 'open drawer', 'take mittens', 'wear mittens', 'n', 'take net', 'take fern', 'give tin to cat', 'e', 'take cell', 'w', 'w', 'w', 'take screwdriver', 's', 'take ladder', 'n', 'n', 'take atlas']) await send(l);
    const order = /in this order: (\w+), then (\w+), then (\w+)/.exec(await send('read atlas')); assert.ok(order, 'the atlas names three stars');
    for (const l of ['s', 'w', 'take ring', 's', ...order.slice(1).map((x) => 'press ' + x), 'take fork', 'n', 'e', 'e', 'e', 'unscrew grille with screwdriver', 'take crystal', 'w', 'n', 'clean lens with cloth', 'focus telescope', 'take lens', 'u', 'put lens in beacon', 'put crystal in beacon', 'put cell in beacon', 'put fork in beacon']) await send(l);
    const mid = await st(); assert.ok(mid.score > 0 && mid.score < 100 && !mid.won, 'before the lever the score is part way: ' + mid.score);
    const end = await send('pull lever');
    const last = await st();
    assert.match(end, /THE END/); assert.equal(last.score, 100); assert.equal(last.won, true);
    assert.match(await page.textContent('#score'), /Score 100\/100/); assert.match(await page.textContent('#log'), /Rank: Beacon Keeper/);
    await shot(page, 'beacon-keeper-win-' + size);
    assert.deepEqual(errors, []); await ctx.close();
  });
  test('Comet Chase level 1 is cleared by an autopilot that reads only window.cometChase, at ' + size + ' wide', { skip: SKIP }, async () => {
    const { ctx, page, errors } = await open(size, '/games/comet-chase/');
    await page.waitForFunction(() => !!window.cometChase, null, { timeout: 15000 });
    let cleared = 0; const log = [];
    for (const seed of [11, 12, 13]) {
      const r = await page.evaluate(autopilot, { seed, maxSteps: 12000 }); log.push(seed + ':' + r.level + '/' + r.phase + '/' + r.lives + 'L/' + r.score);
      if (r.level >= 2) cleared++;
      if (seed === 11) await shot(page, 'comet-chase-level1-' + size);
    }
    console.log('comet chase autopilot, ' + size + ': ' + log.join('  '));
    assert.equal(cleared, 3, 'cleared level 1 on ' + cleared + ' of 3 seeds (' + log.join(', ') + ')');
    assert.deepEqual(errors, []); await ctx.close();
  });
}
