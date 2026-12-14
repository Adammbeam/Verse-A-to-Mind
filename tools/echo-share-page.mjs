// Echo Rooms share, end to end with a real browser: a room recorded in one browser context (Chrome with a fake microphone) is shared with the Share button, and the link opens the
// same room in a FRESH context at phone and desktop size. The page's /api/echo-share is the real route (functions/api/echo-share.js) over a fake bucket and a fake D1.
// Run:  node tools/echo-share-page.mjs <shots dir>   (set ECHO_BASE=https://a-to-mind.com to run the same steps against the live site, which uses its own API)
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { DatabaseSync } from 'node:sqlite'; import { chromium } from 'playwright-core';
import * as route from '../void-live-deploy/functions/api/echo-share.js';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'void-live-deploy'), out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.tflite': 'application/octet-stream' };
const db = new DatabaseSync(':memory:'), objs = new Map();
const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { db.prepare(sql).run(...a); return {}; }, first: async () => db.prepare(sql).get(...a) || null, _run: () => db.prepare(sql).run(...a) });
const env = { SALT: 'page-test-salt', DB: { prepare: (q) => stmt(q), batch: async (l) => { l.forEach((s) => s._run()); return []; } }, // secret-scan: ok (made-up salt)
  FILMS: { put: async (k, v, o) => { objs.set(k, { v: new Uint8Array(v), meta: o.customMetadata }); }, get: async (k) => (objs.has(k) ? { body: objs.get(k).v } : null), head: async (k) => (objs.has(k) ? { customMetadata: objs.get(k).meta } : null), delete: async (k) => { objs.delete(k); } } };
const serve = async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/echo-share') {
    const chunks = []; for await (const c of req) chunks.push(c); const body = Buffer.concat(chunks);
    const request = new Request('http://x' + req.url, { method: req.method, headers: { 'cf-connecting-ip': '203.0.113.9' }, ...(req.method === 'POST' ? { body } : {}) });
    const r = await route['onRequest' + req.method[0] + req.method.slice(1).toLowerCase()]({ request, env }); res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(Buffer.from(await r.arrayBuffer()));
  }
  let f = path.join(root, u.pathname); if (f.endsWith('/')) f += 'index.html';
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('no'); } res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
};
const srv = http.createServer((q, s) => serve(q, s).catch((e) => { s.writeHead(500); s.end(String(e)); }));
const LIVE = process.env.ECHO_BASE; let base = LIVE; if (!LIVE) { await new Promise((r) => srv.listen(0, r)); base = 'http://localhost:' + srv.address().port; }
// the fake room: 16-bit mono 48 kHz, 40 s, low room tone with a knock every 4 s
const R = 48000, N = R * 40, pcm = Buffer.alloc(44 + N * 2); let lp = 0, seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + N * 2, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(R, 24); pcm.writeUInt32LE(R * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(N * 2, 40);
for (let i = 0; i < N; i++) { lp = lp * 0.97 + (rnd() * 2 - 1) * 0.006; const t = i / R, k = t % 4; let v = lp * 1.2; if (k > 1 && k < 1.25) v += (0.5 * Math.sin(2 * Math.PI * 140 * t) + 0.4 * (rnd() * 2 - 1)) * Math.exp(-(k - 1) * 9) * 1.4; pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2); }
const wav = path.join(os.tmpdir(), 'echo-share-room.wav'); fs.writeFileSync(wav, pcm);
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + wav] });
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail = 1; };
const mk = async (w, h, init) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, permissions: ['microphone', 'clipboard-read', 'clipboard-write'], deviceScaleFactor: 2 }), p = await ctx.newPage(), errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/^(INFO|WARNING|[IW]\d{4})|Failed to load resource/.test(m.text())) errs.push(m.text()); }); p.on('pageerror', (e) => errs.push(String(e))); if (init) await p.addInitScript(init); return { ctx, p, errs }; };
const A = await mk(390, 844); await A.p.goto(base + '/echo-rooms/', { waitUntil: 'load' }); await A.p.click('#rec'); await A.p.waitForSelector('#room:not([hidden])', { timeout: 40000 });
ok(await A.p.locator('#share').isVisible(), 'a Share button is on the room'); const made = await A.p.evaluate(() => window.__echo.room);
await A.p.click('#share'); await A.p.waitForFunction(() => /^(Link copied|Link:|Shared)/.test(document.getElementById('msg').textContent), null, { timeout: 15000 });
const said = await A.p.locator('#msg').innerText(), link = (said.match(/https?:\/\/\S+/) || [''])[0]; ok(/\/echo-rooms\/\?s=[a-z2-7]{10}$/.test(link), 'Share made a short link: ' + link);
ok((await A.p.evaluate(() => navigator.clipboard.readText())) === link, 'the copied text is the link'); ok(await A.p.locator('#unshare').isVisible(), 'Stop sharing shows for the maker'); await A.p.screenshot({ path: path.join(out, '1-maker-390-after-share.png') });
const sheet = await A.p.evaluate(async () => { let got = null; navigator.share = async (d) => { got = d; }; document.getElementById('share').click(); await new Promise((r) => setTimeout(r, 400)); return got; });
ok(sheet && /\?s=/.test(sheet.url) && sheet.url === link, 'with a share sheet (a phone) Share hands it the same link: ' + (sheet && sheet.url));
for (const [w, h, tag] of [[390, 844, 'phone-390'], [1280, 800, 'desktop-1280']]) {
  const V = await mk(w, h); await V.p.goto(link, { waitUntil: 'load' }); await V.p.waitForSelector('#room:not([hidden])', { timeout: 15000 }); await V.p.waitForTimeout(300);
  const got = await V.p.evaluate(() => window.__echo.room); ok(got.things.length === made.things.length && got.things.length >= 2, tag + ': a fresh browser sees the same room: ' + got.things.length + ' sounds (made ' + made.things.length + ')');
  ok(Math.abs(got.seconds - made.seconds) < 0.5 && got.things.every((o, i) => o.label === made.things[i].label && Math.abs(o.x - made.things[i].x) < 1e-6), tag + ': same length, same names, same places');
  ok(/Tap Enter/.test(await V.p.locator('#msg').innerText()), tag + ': it says to tap Enter'); ok(await V.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), tag + ': no sideways overflow');
  await V.p.screenshot({ path: path.join(out, '2-visitor-' + tag + '-opened.png') });
  await V.p.click('#enter'); await V.p.waitForTimeout(1500); ok(await V.p.evaluate(() => window.__echo.playing), tag + ': Enter plays it'); ok((await V.p.evaluate(() => window.__echo.level())) > 0.002, tag + ': and it makes sound: ' + (await V.p.evaluate(() => window.__echo.level())).toFixed(4));
  await V.p.click('#things button >> nth=0'); await V.p.waitForTimeout(300); ok(/away\./.test(await V.p.locator('#msg').innerText()), tag + ': tapping a sound plays it where it stands');
  await V.p.screenshot({ path: path.join(out, '3-visitor-' + tag + '-playing.png') }); ok(V.errs.length === 0, tag + ': no console errors' + (V.errs.length ? ': ' + V.errs[0] : '')); await V.ctx.close(); }
const V3 = await mk(390, 844); await V3.p.goto(base + '/echo-rooms/?s=aaaaaaaaaa', { waitUntil: 'load' }); await V3.p.waitForFunction(() => /not there/.test(document.getElementById('msg').textContent), null, { timeout: 8000 }); ok(true, 'a link to nothing says so'); await V3.ctx.close();
const V4 = await mk(390, 844); await V4.p.goto(link, { waitUntil: 'load' }); await V4.p.waitForSelector('#room:not([hidden])'); await V4.p.click('#share'); await V4.p.waitForFunction(() => /^(Link copied|Link:)/.test(document.getElementById('msg').textContent)); ok((await V4.p.locator('#msg').innerText()).endsWith(link), 'a visitor sharing it again hands on the same link'); ok(!(await V4.p.locator('#unshare').isVisible()), 'and cannot stop the maker\'s link'); await V4.ctx.close();
await A.p.click('#unshare'); await A.p.waitForFunction(() => /^Stopped/.test(document.getElementById('msg').textContent), null, { timeout: 8000 });
const V5 = await mk(390, 844); await V5.p.goto(link, { waitUntil: 'load' }); await V5.p.waitForFunction(() => /not there/.test(document.getElementById('msg').textContent), null, { timeout: 8000 }); ok(true, 'after Stop sharing the link no longer opens the room'); await V5.p.screenshot({ path: path.join(out, '4-visitor-390-after-stop.png') }); await V5.ctx.close();
ok(A.errs.length === 0, 'maker: no console errors' + (A.errs.length ? ': ' + A.errs[0] : '')); await A.ctx.close(); await b.close(); srv.close(); process.exit(fail);
