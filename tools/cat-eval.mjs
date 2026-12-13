// cat-eval.mjs: run the REAL pipeline (lib/cat-audio.js + lib/cat-classify.js) on real recordings and enforce the bars.
// node tools/cat-eval.mjs [--no-nc] [--lib <dir>] [--json]     (run tools/cat-eval-fetch.mjs first; needs ffmpeg)
// Gate: 4-way cat accuracy (purr, hiss/growl, demand = waiting for food, distress = isolation) overall >= 70%, hiss >= 85%,
//       purr >= 85%, and every non-cat clip (speech, tv, music, household, other animals) must give NO cat result.
// Nothing is synthetic or hard-coded: ffmpeg decodes the downloaded files. Clips longer than 6 s are cut to their loudest 6 s.
// Features are cached per clip (tools/.cat-eval-clips/features-<hash of cat-audio.js + this file>.json): re-scoring after a
// classifier-only change takes a second.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { cpus } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const libDir = resolve(here, argv.includes('--lib') ? argv[argv.indexOf('--lib') + 1] : '../void-live-deploy/lib');
const CLIPS = join(here, '.cat-eval-clips'), SR = 44100, SECS = 6;

function decode(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-t', '60', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 29 });
  if (r.status !== 0) throw new Error('ffmpeg failed on ' + file);
  const b = r.stdout, all = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length - (b.length % 4))), W = SECS * SR;
  if (all.length <= W) return all;
  let best = 0, bestE = -1;
  for (let s = 0; s + W <= all.length; s += SR >> 1) { let e = 0; for (let i = s; i < s + W; i += 16) e += all[i] * all[i]; if (e > bestE) { bestE = e; best = s; } }
  return all.subarray(best, best + W);
}

if (!isMainThread) {
  const { analyzeSamples } = await import(pathToFileURL(join(libDir, 'cat-audio.js')).href);
  parentPort.on('message', (job) => {
    let out;
    try { out = { id: job.id, f: analyzeSamples(decode(job.file), SR) }; } catch (e) { out = { id: job.id, err: e.message }; }
    parentPort.postMessage(out);
  });
} else {
  const set = JSON.parse(readFileSync(join(here, 'cat-eval-set.json'), 'utf8'));
  if (!existsSync(join(libDir, 'cat-audio.js')) || !existsSync(join(libDir, 'cat-classify.js'))) { console.error('cat-audio.js / cat-classify.js not found in ' + libDir + ' (the cat translator has not landed here yet)'); process.exit(2); }
  const jobs = [];
  for (const c of set.clips) {
    const f = existsSync(CLIPS) && readdirSync(CLIPS).find((n) => n.startsWith(c.id + '.'));
    if (!f) { console.error('missing clip ' + c.id + ': run node tools/cat-eval-fetch.mjs'); process.exit(2); }
    jobs.push({ id: c.id, file: join(CLIPS, f), expect: c.expect, label: c.label });
  }
  if (!argv.includes('--no-nc')) {
    const dir = join(CLIPS, 'catmeows', 'dataset');
    if (!existsSync(dir)) { console.error('CatMeows missing: run node tools/cat-eval-fetch.mjs (or pass --no-nc)'); process.exit(2); }
    const all = readdirSync(dir).filter((n) => n.endsWith('.wav')).sort();
    for (const [k, cls] of Object.entries(set.catmeows.map)) {
      const mine = all.filter((n) => n.startsWith(k + '_')), step = Math.max(1, Math.floor(mine.length / set.catmeows.perClass));
      mine.filter((_, i) => i % step === 0).slice(0, set.catmeows.perClass).forEach((n) => jobs.push({ id: 'catmeows-' + n, file: join(dir, n), expect: cls, label: 'catmeows-' + k }));
    }
  }
  const key = createHash('sha1').update(readFileSync(join(libDir, 'cat-audio.js'))).update(readFileSync(fileURLToPath(import.meta.url))).digest('hex').slice(0, 10);
  const cacheFile = join(CLIPS, 'features-' + key + '.json');
  const cache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {};
  const todo = jobs.filter((j) => !cache[j.id]);
  if (todo.length) {
    const N = Math.max(1, Math.min(4, cpus().length - 1)); let next = 0, done = 0;
    await new Promise((fin) => {
      for (let w = 0; w < N; w++) {
        const wk = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2) });
        const feed = () => (next < todo.length ? wk.postMessage(todo[next++]) : wk.terminate());
        wk.on('message', (m) => { cache[m.id] = m; if (++done % 20 === 0) console.error('analysed ' + done + '/' + todo.length); if (done === todo.length) fin(); else feed(); });
        wk.on('error', (e) => { console.error(e); process.exit(2); });
        feed();
      }
    });
    writeFileSync(cacheFile, JSON.stringify(cache));
  }
  const { classify } = await import(pathToFileURL(join(libDir, 'cat-classify.js')).href);
  const rows = jobs.map((j) => {
    const m = cache[j.id]; let got = 'ERROR', conf = 0;
    if (m.f) { const r = classify(m.f, new Set()); got = r.top; conf = r.conf; } else if (/quiet|short/i.test(m.err)) got = null;
    return { ...j, got, conf, f: m.f, err: m.err };
  });
  const brief = (f) => (f ? 'voiced ' + f.voiced.toFixed(1) + 's, ' + f.calls + ' calls, f0 ' + Math.round(f.f0Med) + ', flat ' + f.flatness.toFixed(2) + ', zcr ' + f.zcr.toFixed(2) + ', purr ' + f.purr : '');
  const classes = ['demand', 'distress', 'purr', 'hiss'], cols = ['demand', 'distress', 'purr', 'hiss', 'none', 'other', 'ERROR'];
  const cell = (g) => (g === null || g === undefined ? 'none' : classes.includes(g) ? g : g === 'ERROR' ? 'ERROR' : 'other');
  const cat = rows.filter((r) => classes.includes(r.expect));
  const m = {}; for (const r of cat) { (m[r.expect] ||= {}); m[r.expect][cell(r.got)] = (m[r.expect][cell(r.got)] || 0) + 1; }
  console.log('CONFUSION (rows = real label, columns = classifier output), ' + cat.length + ' real cat clips');
  console.log('expected'.padEnd(10) + cols.map((c) => c.padStart(9)).join('') + '   acc');
  const acc = {}; let ok = 0;
  for (const c of classes) {
    const row = m[c] || {}, n = Object.values(row).reduce((a, b) => a + b, 0); acc[c] = n ? (row[c] || 0) / n : 0; ok += row[c] || 0;
    console.log(c.padEnd(10) + cols.map((k) => String(row[k] || 0).padStart(9)).join('') + '   ' + (acc[c] * 100).toFixed(0).padStart(3) + '% (' + (row[c] || 0) + '/' + n + ')');
  }
  const overall = cat.length ? ok / cat.length : 0;
  const other = rows.filter((r) => r.expect === 'cat');
  console.log('\nOTHER CAT SOUNDS (reported only): ' + other.filter((r) => r.got).length + '/' + other.length + ' recognised as a cat sound');
  const neg = rows.filter((r) => r.expect === null), bad = neg.filter((r) => r.got !== null);
  console.log('NEGATIVES: ' + neg.length + ' non-cat clips, cat results produced: ' + bad.length);
  const byLabel = {}; for (const r of neg) { (byLabel[r.label] ||= [0, 0])[1]++; if (r.got !== null) byLabel[r.label][0]++; }
  for (const [l, [b, n]] of Object.entries(byLabel)) console.log('  ' + l.padEnd(13) + b + '/' + n + ' wrongly became a cat result');
  for (const r of bad) console.log('  FALSE CAT  ' + r.id + ' -> ' + r.got + ' ' + r.conf + '%  ' + (brief(r.f) || r.err));
  const bars = set.bars, fails = [];
  if (overall < bars.overall) fails.push('overall ' + (overall * 100).toFixed(0) + '% < ' + bars.overall * 100 + '%');
  for (const c of ['hiss', 'purr']) if (acc[c] < bars[c]) fails.push(c + ' ' + (acc[c] * 100).toFixed(0) + '% < ' + bars[c] * 100 + '%');
  if (bad.length > bars.negativeCatResults) fails.push(bad.length + ' non-cat clips produced a cat result (must be ' + bars.negativeCatResults + ')');
  console.log('\nOVERALL ' + (overall * 100).toFixed(1) + '% (' + ok + '/' + cat.length + ')  hiss ' + (acc.hiss * 100).toFixed(0) + '%  purr ' + (acc.purr * 100).toFixed(0) + '%  food ' + (acc.demand * 100).toFixed(0) + '%  isolation ' + (acc.distress * 100).toFixed(0) + '%');
  if (argv.includes('--json')) console.log(JSON.stringify(rows.map((r) => ({ id: r.id, label: r.label, expect: r.expect, got: r.got, f: r.f }))));
  console.log(fails.length ? 'FAIL: ' + fails.join('; ') : 'PASS');
  process.exit(fails.length ? 1 : 0);
}
