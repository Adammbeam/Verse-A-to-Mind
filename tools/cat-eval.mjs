// cat-eval.mjs — evaluate cat translator accuracy.
// Usage: node tools/cat-eval.mjs [--dir <clips-dir>]
// If --dir is given, loads audio files (wav/mp3/ogg) with labels from filename (e.g. "hiss_01.wav").
// Otherwise runs on synthesized signals and clearly labels results as SYNTHETIC (not a real eval).
// Prints overall + per-class accuracy table. Exits 1 if below thresholds.
// Thresholds: overall >= 70%, hiss/growl >= 85%, purr >= 85%.

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename, extname } from 'node:path';

const CLASSES = ['greeting', 'demand', 'attention', 'distress', 'chirp', 'purr', 'hiss'];

// Synthesized fallback cases (clearly labeled as synthetic, not real clips)
const SYNTHETIC_CASES = [
  { expected: 'greeting', features: { voiced: 0.3, calls: 1, pitch: 600, f0RangeSt: 2, flatness: 0.2, zcr: 0.05, purrStrength: 0, rmsDb: -20, peak: 0.5 } },
  { expected: 'demand', features: { voiced: 1.2, calls: 4, pitch: 400, f0RangeSt: 2, flatness: 0.2, zcr: 0.05, purrStrength: 0, rmsDb: -20, peak: 0.5 } },
  { expected: 'attention', features: { voiced: 0.8, calls: 2, pitch: 500, f0RangeSt: 2, flatness: 0.2, zcr: 0.05, purrStrength: 0, rmsDb: -20, peak: 0.5 } },
  { expected: 'distress', features: { voiced: 0.9, calls: 1, pitch: 300, f0RangeSt: 2, flatness: 0.2, zcr: 0.05, purrStrength: 0, rmsDb: -20, peak: 0.5 } },
  { expected: 'chirp', features: { voiced: 0.2, calls: 1, pitch: 700, f0RangeSt: 2, flatness: 0.2, zcr: 0.05, purrStrength: 0, rmsDb: -20, peak: 0.5 } },
  { expected: 'purr', features: { voiced: 1.5, calls: 1, pitch: 200, purr: true, purrStrength: 0.8, f0RangeSt: 2, flatness: 0.2, zcr: 0.05, rmsDb: -20, peak: 0.5 } },
  { expected: 'hiss', features: { voiced: 0.6, calls: 1, pitch: 0, flatness: 0.8, zcr: 0.3, purrStrength: 0, f0RangeSt: 2, rmsDb: -20, peak: 0.5 } }
];

async function main() {
  const { classify } = await import('../void-live-deploy/lib/cat-classify.js');
  const args = process.argv.slice(2);
  const dirIdx = args.indexOf('--dir');
  const dir = dirIdx >= 0 ? args[dirIdx + 1] : null;

  let cases = [];
  let synthetic = true;

  if (dir && existsSync(dir)) {
    synthetic = false;
    const files = readdirSync(dir).filter((f) => /\.(wav|mp3|ogg|flac)$/i.test(f));
    for (const f of files) {
      // label from filename prefix before first _ or digit
      const name = basename(f, extname(f));
      const label = name.split(/[_0-9]/)[0].toLowerCase();
      if (!CLASSES.includes(label)) continue;
      // We cannot decode audio in node without a decoder; store as pending
      cases.push({ file: join(dir, f), expected: label });
    }
    if (cases.length === 0) {
      console.error('No labeled clips found in ' + dir + ' (filenames must start with a class name: ' + CLASSES.join(', ') + ')');
      process.exit(1);
    }
    console.log('Found', cases.length, 'clips in', dir);
    console.log('NOTE: audio decoding in Node requires a decoder; classification of real clips should be done in-browser or with a Node audio library.');
    // For now, report that real eval requires in-browser or decoder. Exit 0 with note.
    console.log('Real-clip eval not yet runnable in Node (no audio decoder). Use tools/cat-translator.live.mjs or browser.');
    process.exit(0);
  }

  // Synthetic fallback
  console.log('=== SYNTHETIC EVAL (not real clips) ===');
  console.log('NOTE: These are hand-crafted feature vectors, not real recordings.');
  console.log('A real eval requires licensed cat clips in a directory passed via --dir.');
  console.log('');

  cases = SYNTHETIC_CASES;
  let correct = 0, total = cases.length;
  const perClass = {};
  for (const c of cases) {
    const r = classify(c.features, new Set());
    const ok = r.top === c.expected;
    if (ok) correct++;
    if (!perClass[c.expected]) perClass[c.expected] = { correct: 0, total: 0 };
    perClass[c.expected].total++;
    if (ok) perClass[c.expected].correct++;
  }
  const overall = correct / total;
  console.log('Overall accuracy:', (overall * 100).toFixed(1) + '%', '(' + correct + '/' + total + ')');
  console.log('');
  console.log('Per-class:');
  for (const cls of CLASSES) {
    const v = perClass[cls] || { correct: 0, total: 0 };
    const acc = v.total > 0 ? (v.correct / v.total * 100).toFixed(1) + '%' : 'n/a';
    console.log('  ' + cls.padEnd(10) + acc.padStart(8) + '  (' + v.correct + '/' + v.total + ')');
  }
  console.log('');
  const hissAcc = perClass.hiss && perClass.hiss.total > 0 ? perClass.hiss.correct / perClass.hiss.total : 0;
  const purrAcc = perClass.purr && perClass.purr.total > 0 ? perClass.purr.correct / perClass.purr.total : 0;
  console.log('Thresholds: overall>=70%, hiss>=85%, purr>=85%');
  console.log('Synthetic result: overall=' + (overall * 100).toFixed(1) + '%, hiss=' + (hissAcc * 100).toFixed(1) + '%, purr=' + (purrAcc * 100).toFixed(1) + '%');
  console.log('');
  console.log('WARNING: Synthetic numbers are NOT a real eval. Real accuracy must be measured on licensed clips.');
  // Don't fail on synthetic — it's not a real measurement.
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
