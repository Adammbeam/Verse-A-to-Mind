// A person-like run of /echo-rooms/ at 390 px (Chrome with a fake microphone playing a made-up room: low room tone with three knocks): record 10 s, the room appears and plays,
// Stop stops it, a blocked mic says so, no sideways overflow, no console errors. Saves screenshots into the directory given.  node tools/echo-rooms-page.mjs <dir>
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { chromium } from 'playwright-core';
import { mulberry32 } from '../void-live-deploy/lib/echo-dsp.js'; import { decodeFile, CACHE } from './echo-audio-util.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'void-live-deploy'), out = process.argv[2] || '.';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.tflite': 'application/octet-stream' };
const srv = http.createServer((req, res) => { const u = new URL(req.url, 'http://x'); let f = path.join(root, u.pathname); if (f.endsWith('/')) f += 'index.html';
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('no'); } res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => srv.listen(0, r)); const base = 'http://localhost:' + srv.address().port;
// the fake room: 16-bit mono 48 kHz, 40 s (the fake device loops it): filtered noise at about -30 dB with a knock (a 700 Hz burst) every 4 s
const R = 48000, N = R * 40, r = mulberry32(5), pcm = Buffer.alloc(44 + N * 2); let lp = 0;
pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + N * 2, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(R, 24); pcm.writeUInt32LE(R * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(N * 2, 40);
for (let i = 0; i < N; i++) { lp = lp * 0.97 + (r() * 2 - 1) * 0.03; const t = i / R, k = t % 4; let v = lp * 1.2 * (1 + 0.3 * Math.sin(t * 1.7)); if (k > 1 && k < 1.25) v += (0.5 * Math.sin(2 * Math.PI * 140 * t) + 0.4 * (r() * 2 - 1)) * Math.exp(-(k - 1) * 12); pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2); }
const wav = path.join(os.tmpdir(), 'echo-fake-room.wav'); fs.writeFileSync(wav, pcm);
const wav2 = path.join(os.tmpdir(), 'echo-real-room.wav');
// the real room: a room tone (CC0), a cat at 4 s, a dog at 12 s and a person talking from 20 s to 26 s, all real Freesound clips (node tools/echo-eval-fetch.mjs fetches them), 30 s
const real = [329533, 66518, 495658, 503541].every((id) => fs.existsSync(path.join(CACHE, id + '.mp3')));
if (real) {
  const clip = (id, s = 0) => decodeFile(path.join(CACHE, id + '.mp3'), R, s), peak = (x, p) => { let m = 1e-9; for (const v of x) m = Math.max(m, Math.abs(v)); return x.map((v) => v * p / m); };
  const tone = clip(329533), M = R * 40, mix = new Float32Array(M); let rs = 0; for (const v of tone) rs += v * v; const g = 0.02 / Math.sqrt(rs / tone.length); for (let i = 0; i < M; i++) mix[i] = tone[i % tone.length] * g;
  for (const [id, at, sec] of [[66518, 4, 0], [495658, 12, 0], [503541, 20, 6]]) { const x = peak(clip(id, sec), 0.6); for (let i = 0; i < x.length && at * R + i < M; i++) mix[at * R + i] += x[i]; }
  const o = Buffer.alloc(44 + M * 2); pcm.copy(o, 0, 0, 44); o.writeUInt32LE(36 + M * 2, 4); o.writeUInt32LE(M * 2, 40); for (let i = 0; i < M; i++) o.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(mix[i] * 32767))), 44 + i * 2); fs.writeFileSync(wav2, o);
}
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome', '/usr/bin/google-chrome'].find((x) => fs.existsSync(x)), args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + (process.env.ECHO_REAL && real ? wav2 : wav)] });
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail = 1; };
const mk = async (init) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'], deviceScaleFactor: 2 }), p = await ctx.newPage(), errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/^(INFO|WARNING|[IW]\d{4})/.test(m.text())) errs.push(m.text()); }); p.on('pageerror', (e) => errs.push(String(e))); if (init) await p.addInitScript(init); return { ctx, p, errs }; };
if (!process.env.ECHO_REAL) { const { ctx, p, errs } = await mk(); await p.goto(base + '/echo-rooms/', { waitUntil: 'load' });
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'no sideways overflow at 390 px'); ok((await p.locator('h1').innerText()) === 'Echo Rooms', 'the title is Echo Rooms');
  await p.click('#rec'); await p.waitForSelector('#room:not([hidden])', { timeout: 25000 });
  const m0 = await p.locator('#msg').innerText(); ok(/Playing the room/.test(m0), 'the room appears after 10 s and says it is playing' + (/Playing/.test(m0) ? '' : ' (it said: ' + m0 + ')'));
  await p.waitForTimeout(1500); const lv = await p.evaluate(() => window.__echo.level()); ok(lv > 0.002, 'the room makes sound: peak ' + lv.toFixed(4)); ok((await p.evaluate(() => window.__echo.room.seconds)) >= 3, 'the bed is at least 3 s long');
  console.log('room', JSON.stringify(await p.evaluate(() => window.__echo.room))); const n = await p.evaluate(() => window.__echo.room.things.length); ok(n >= 2 && n <= 8 && (await p.locator('#things button').count()) === n, 'the knocks are objects in the room: ' + n + ' sounds, each with a button');
  await p.click('#things button >> nth=0'); await p.waitForTimeout(300); ok(/away\./.test(await p.locator('#msg').innerText()), 'tapping a sound plays it where it stands and says where');
  const box = await p.locator('#stage').boundingBox(); await p.mouse.click(box.x + box.width * 0.9, box.y + box.height * 0.92); const me = await p.evaluate(() => window.__echo.me); ok(me.x > 1.5 && me.z > 2.5, 'tapping the floor walks there: ' + me.x + ' m, ' + me.z + ' m');
  await p.screenshot({ path: path.join(out, 'echo-rooms-390.png') });
  await p.click('#halt'); ok(!(await p.evaluate(() => window.__echo.playing)) && /Stopped/.test(await p.locator('#msg').innerText()), 'Stop stops it and says so');
  await p.click('#enter'); await p.waitForTimeout(800); ok(await p.evaluate(() => window.__echo.playing), 'Enter starts it again');
  await p.click('#save'); await p.waitForFunction(() => /^Saved/.test(document.getElementById('msg').textContent), null, { timeout: 5000 }); const was = await p.evaluate(() => window.__echo.room.seed);
  await p.reload({ waitUntil: 'load' }); await p.waitForSelector('#saved li button'); ok(/Open · .* sounds/.test(await p.locator('#saved li button').first().innerText()), 'after a reload the saved room is listed');
  await p.click('#saved li button >> nth=0'); await p.waitForSelector('#room:not([hidden])'); ok((await p.evaluate(() => window.__echo.room.seed)) === was && (await p.evaluate(() => window.__echo.room.things.length)) >= 2, 'opening it brings the same room back, with its sounds');
  await p.click('#save'); await p.waitForTimeout(400); ok(/free plan keeps 1 room/.test(await p.locator('#msg').innerText()), 'a second room on the free plan says why it was not saved');
  await p.click('#saved li button >> nth=1'); await p.waitForTimeout(400); ok(await p.locator('#saved li').count() === 0, 'Delete removes it');
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs[0] : '')); await ctx.close(); }
if (!process.env.ECHO_REAL) { const { ctx, p } = await mk(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' })); });
  await p.goto(base + '/echo-rooms/', { waitUntil: 'load' }); await p.click('#rec'); await p.waitForTimeout(600);
  ok((await p.locator('#msg').innerText()) === 'Mic blocked.', 'a blocked mic says "Mic blocked."'); ok(await p.locator('#rec').isEnabled(), 'Record works again after a failure'); await p.screenshot({ path: path.join(out, 'echo-rooms-blocked-390.png') }); await ctx.close(); }
if (process.env.ECHO_REAL) { // the real scene: run as  ECHO_REAL=1 node tools/echo-rooms-page.mjs <dir>
  ok(real, 'the real clips are in tools/.cache/echo-eval (node tools/echo-eval-fetch.mjs)'); if (real) {
    const { ctx, p, errs } = await mk(); await p.goto(base + '/echo-rooms/', { waitUntil: 'load' }); await p.selectOption('#len', '30'); await p.click('#rec'); await p.waitForSelector('#room:not([hidden])', { timeout: 90000 });
    const room = await p.evaluate(() => window.__echo.room); console.log('room', JSON.stringify(room), 'msg:', await p.locator('#msg').innerText());
    const names = room.things.map((o) => o.label); ok(names.includes('Cat') && names.includes('Dog'), 'the cat at 4 s is named Cat and the dog at 12 s is named Dog: ' + names.join(', '));
    ok(room.voice >= 4 && !room.voices, 'the talking from 20 s to 26 s is found (' + room.voice + ' windows) and cut out of the bed'); ok(!room.things.some((o) => o.t0 > 19 && o.t0 < 27), 'no sound in the room comes from the talking');
    await p.screenshot({ path: path.join(out, 'echo-rooms-real-390.png') }); await p.click('#save'); await p.waitForFunction(() => /^Saved/.test(document.getElementById('msg').textContent), null, { timeout: 5000 }); await p.reload({ waitUntil: 'load' }); await p.waitForSelector('#saved li button'); await p.click('#saved li button >> nth=0'); await p.waitForSelector('#room:not([hidden])'); const back = await p.evaluate(() => window.__echo.room.things.map((o) => o.label).join(',')); ok(back === names.join(','), 'the names survive a reload: ' + back); ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs[0] : '')); await ctx.close();
  }
}
await b.close(); srv.close(); process.exit(fail);
