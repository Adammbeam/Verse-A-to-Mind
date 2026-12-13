// cat-eval.mjs — evaluate cat translator accuracy on test clips.
// Usage: node tools/cat-eval.mjs [--dir <clips-dir>]
// Prints overall + per-class accuracy. Exits 1 if below thresholds.

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// Minimal: evaluate on synthesized signals since real clips may not be present.
// Each test case: { label, features } -> expected class.
const cases = [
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
  for (const [cls, v] of Object.entries(perClass)) {
    console.log('  ' + cls + ':', (v.correct / v.total * 100).toFixed(1) + '%', '(' + v.correct + '/' + v.total + ')');
  }
  // thresholds
  const hissAcc = perClass.hiss ? perClass.hiss.correct / perClass.hiss.total : 0;
  const purrAcc = perClass.purr ? perClass.purr.correct / perClass.purr.total : 0;
  let pass = overall >= 0.70 && hissAcc >= 0.85 && purrAcc >= 0.85;
  if (!pass) {
    console.error('FAIL: below thresholds (overall>=70%, hiss>=85%, purr>=85%)');
    process.exit(1);
  }
  console.log('PASS');
}

main().catch((e) => { console.error(e); process.exit(1); });
