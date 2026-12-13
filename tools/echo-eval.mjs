// Measures Echo Rooms' sound namer on real recordings: every clip of tools/echo-eval-set.json (node tools/echo-eval-fetch.mjs first) goes through the page's own classifier
// (lib/echo-classify.js: MediaPipe + YAMNet in Chrome) and lib/echo-groups.json's rule. Prints precision and recall per label and the voice test, and exits 1 when a label is
// under 0.90 precision or 0.50 recall, or the voice test is under 0.90 recall. The sound clips are single clean sounds (a cat, a dog, a tap, plates). The room tones (group bed) are never named in Echo Rooms, so they only count in the voice test.
//   node tools/echo-eval.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { chromium } from 'playwright-core';
import { labelOf } from '../void-live-deploy/lib/echo-classify.js'; import { evalSet, clipPath, HERE } from './echo-audio-util.mjs';
const root = path.resolve(HERE, '..', 'void-live-deploy'), G = JSON.parse(fs.readFileSync(path.join(root, 'lib', 'echo-groups.json'), 'utf8'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };
const srv = http.createServer((q, s) => { const f = path.join(root, new URL(q.url, 'http://x').pathname); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
await new Promise((r) => srv.listen(0, r));
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome', '/usr/bin/google-chrome'].find((x) => fs.existsSync(x)), args: ['--no-sandbox'] });
const p = await b.newPage(); await p.goto('http://localhost:' + srv.address().port + '/echo-rooms/index.html', { waitUntil: 'load' });
await p.evaluate(async () => { const m = await import('/lib/echo-classify.js'); window.clf = await m.loadClassifier(); window.M = m; });
const rows = [];
for (const c of evalSet()) {
  const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', clipPath(c), '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }).stdout, x = Array.from(new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)));
  const sc = await p.evaluate(([x]) => Array.from(window.M.maxScores(window.M.windowScores(window.clf, new Float32Array(x), 16000))), [x]);
  rows.push({ c, r: labelOf(sc, G) });
}
await b.close(); srv.close();
for (const x of rows) if (x.c.group !== 'bed' && (x.r.group || null) !== (x.c.group === 'voice' ? null : x.c.group)) console.log('wrong:', x.c.id, x.c.group, '->', x.r.label || 'Sound', 'score', x.r.score, 'speech', x.r.speech, x.c.title);
let fail = 0; console.log('label      clips  precision  recall   named right / named wrong');
for (const g of Object.keys(G.thresholds)) {
  const sounds = rows.filter((x) => x.c.group !== 'bed'), tp = sounds.filter((x) => x.r.group === g && x.c.group === g).length, fp = sounds.filter((x) => x.r.group === g && x.c.group !== g).length, n = rows.filter((x) => x.c.group === g).length, pr = tp / Math.max(1, tp + fp), rc = tp / n;
  console.log(g.padEnd(10), String(n).padStart(5), pr.toFixed(3).padStart(10), rc.toFixed(3).padStart(8), '   ' + tp + ' / ' + fp); if (pr < 0.9 || rc < 0.5) { fail = 1; console.log('FAIL ' + g + ' is under 0.90 precision or 0.50 recall'); }
}
const v = rows.filter((x) => x.c.group === 'voice'), vr = v.filter((x) => x.r.voice).length / v.length, others = rows.filter((x) => x.c.group !== 'voice'); console.log('voice test: recall ' + vr.toFixed(3) + ' on ' + v.length + ' voice clips; ' + (100 * others.filter((x) => x.r.voice).length / others.length).toFixed(1) + '% of the other clips are also kept out');
if (vr < 0.9) { fail = 1; console.log('FAIL the voice test is under 0.90 recall'); } console.log(fail ? 'FAILED' : 'ok: every label meets the bar'); process.exit(fail);
