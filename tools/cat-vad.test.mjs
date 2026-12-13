import test from 'node:test';
import assert from 'node:assert/strict';
import { Segmenter } from '../void-live-deploy/lib/cat-vad.js';

const sr = 48000, N = 2048;
function noise(n, amp, seed) { const d = new Float32Array(n); let s = seed; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647 - 0.5) * amp; } return d; }
function tone(n, f, amp, at) { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = amp * Math.sin((2 * Math.PI * f * (at + i)) / sr); return d; }
function run(timeline) { // timeline: [{ s: seconds, burst: bool }]
  const seg = new Segmenter(sr), found = []; let at = 0, seed = 11;
  for (const { s, burst } of timeline) {
    for (let k = 0; k < Math.floor((s * sr) / N); k++) {
      const c = noise(N, 0.004, seed++); if (burst) { const t = tone(N, 600, 0.3, at); for (let i = 0; i < N; i++) c[i] += t[i]; } at += N;
      found.push(...seg.push(c));
    }
  }
  return found;
}
test('three meow-length bursts in room noise give three segments', () => {
  const f = run([{ s: 4 }, { s: 0.5, burst: true }, { s: 1.5 }, { s: 0.6, burst: true }, { s: 1.5 }, { s: 0.4, burst: true }, { s: 2 }]);
  assert.equal(f.length, 3);
  assert.ok(f.every((x) => x.ms >= 300 && x.ms <= 1500), JSON.stringify(f.map((x) => Math.round(x.ms))));
});
test('room noise alone gives nothing', () => { assert.equal(run([{ s: 8 }]).length, 0); });
test('a 7 s sound is split at 3 s', () => {
  const f = run([{ s: 4 }, { s: 7, burst: true }, { s: 2 }]);
  assert.ok(f.length >= 2 && f.every((x) => x.ms <= 3200));
});
test('a click under 120 ms is dropped', () => {
  assert.equal(run([{ s: 4 }, { s: 0.1, burst: true }, { s: 2 }]).length, 0);
});
