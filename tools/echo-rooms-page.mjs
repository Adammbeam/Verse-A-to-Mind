// A person-like run of /echo-rooms/ at 390 px (Chrome with a fake microphone playing a made-up room: low room tone with three knocks): record 10 s, the room appears and plays,
// Stop stops it, a blocked mic says so, no sideways overflow, no console errors. Saves screenshots into the directory given.  node tools/echo-rooms-page.mjs <dir>
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { chromium } from 'playwright-core';
import { mulberry32 } from '../void-live-deploy/lib/echo-dsp.js';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'void-live-deploy'), out = process.argv[2] || '.';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.tflite': 'application/octet-stream' };
const srv = http.createServer((req, res) => { const u = new URL(req.url, 'http://x'); let f = path.join(root, u.pathname); if (f.endsWith('/')) f += 'index.html';
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('no'); } res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => srv.listen(0, r)); const base = 'http://localhost:' + srv.address().port;
// the fake room: 16-bit mono 48 kHz, 40 s (the fake device loops it): filtered noise at about -30 dB with a knock (a 700 Hz burst) every 4 s
const R = 48000, N = R * 40, r = mulberry32(5), pcm = Buffer.alloc(44 + N * 2); let lp = 0;
pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + N * 2, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(R, 24); pcm.writeUInt32LE(R * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(N * 2, 40);
for (let i = 0; i < N; i++) { lp = lp * 0.97 + (r() * 2 - 1) * 0.03; const t = i / R, k = t % 4; let v = lp * 1.2 * (1 + 0.3 * Math.sin(t * 1.7)); if (k > 1 && k < 1.25) v += 0.5 * Math.sin(2 * Math.PI * 700 * t) * Math.exp(-(k - 1) * 14); pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2); }
const wav = path.join(os.tmpdir(), 'echo-fake-room.wav'); fs.writeFileSync(wav, pcm);
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome', '/usr/bin/google-chrome'].find((x) => fs.existsSync(x)), args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + wav] });
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail = 1; };
const mk = async (init) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'], deviceScaleFactor: 2 }), p = await ctx.newPage(), errs = [];
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', (e) => errs.push(String(e))); if (init) await p.addInitScript(init); return { ctx, p, errs }; };
{ const { ctx, p, errs } = await mk(); await p.goto(base + '/echo-rooms/', { waitUntil: 'load' });
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'no sideways overflow at 390 px'); ok((await p.locator('h1').innerText()) === 'Echo Rooms', 'the title is Echo Rooms');
  await p.click('#rec'); await p.waitForSelector('#room:not([hidden])', { timeout: 25000 });
  ok(/Playing the room/.test(await p.locator('#msg').innerText()), 'the room appears after 10 s and says it is playing');
  await p.waitForTimeout(1500); const lv = await p.evaluate(() => window.__echo.level()); ok(lv > 0.002, 'the room makes sound: peak ' + lv.toFixed(4)); ok((await p.evaluate(() => window.__echo.room.seconds)) >= 3, 'the bed is at least 3 s long');
  const n = await p.evaluate(() => window.__echo.room.things.length); ok(n >= 2 && n <= 8 && (await p.locator('#things button').count()) === n, 'the knocks are objects in the room: ' + n + ' sounds, each with a button');
  await p.click('#things button >> nth=0'); await p.waitForTimeout(300); ok(/away\./.test(await p.locator('#msg').innerText()), 'tapping a sound plays it where it stands and says where');
  const box = await p.locator('#stage').boundingBox(); await p.mouse.click(box.x + box.width * 0.9, box.y + box.height * 0.92); const me = await p.evaluate(() => window.__echo.me); ok(me.x > 1.5 && me.z > 2.5, 'tapping the floor walks there: ' + me.x + ' m, ' + me.z + ' m');
  await p.screenshot({ path: path.join(out, 'echo-rooms-390.png') });
  await p.click('#halt'); ok(!(await p.evaluate(() => window.__echo.playing)) && /Stopped/.test(await p.locator('#msg').innerText()), 'Stop stops it and says so');
  await p.click('#enter'); await p.waitForTimeout(800); ok(await p.evaluate(() => window.__echo.playing), 'Enter starts it again');
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs[0] : '')); await ctx.close(); }
{ const { ctx, p } = await mk(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' })); });
  await p.goto(base + '/echo-rooms/', { waitUntil: 'load' }); await p.click('#rec'); await p.waitForTimeout(600);
  ok((await p.locator('#msg').innerText()) === 'Mic blocked.', 'a blocked mic says "Mic blocked."'); ok(await p.locator('#rec').isEnabled(), 'Record works again after a failure'); await p.screenshot({ path: path.join(out, 'echo-rooms-blocked-390.png') }); await ctx.close(); }
await b.close(); srv.close(); process.exit(fail);
