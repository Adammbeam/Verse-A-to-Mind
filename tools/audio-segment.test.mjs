import test from 'node:test';
import assert from 'node:assert/strict';
import { segmentEvents, frameRms, noiseFloor, mergeSpans, complement } from '../void-live-deploy/lib/audio-segment.js';
import { mulberry32 } from '../void-live-deploy/lib/echo-dsp.js';

const R = 16000;
function room(seconds, bursts, seed = 7) { // pink-ish noise + sine bursts [t, dur]
  const r = mulberry32(seed), x = new Float32Array(seconds * R); let lp = 0;
  for (let i = 0; i < x.length; i++) { lp = lp * 0.95 + (r() * 2 - 1) * 0.05; x[i] = lp * 0.4; }
  for (const [t, d] of bursts) for (let i = Math.round(t * R); i < Math.round((t + d) * R); i++) x[i] += 0.3 * Math.sin(2 * Math.PI * 800 * i / R) * Math.min(1, (i - t * R) / 160);
  return x;
}
test('three bursts in room tone give three events around them', () => {
  const ev = segmentEvents(room(10, [[2, 0.5], [5, 0.5], [8, 0.5]]), R);
  assert.equal(ev.length, 3);
  [2, 5, 8].forEach((t, i) => { assert.ok(ev[i].t0 >= t - 0.25 && ev[i].t0 <= t, 'start ' + ev[i].t0); assert.ok(ev[i].t1 >= t + 0.5 && ev[i].t1 <= t + 0.85, 'end ' + ev[i].t1); });
});
test('room tone alone, and silence, give no events', () => {
  assert.deepEqual(segmentEvents(room(10, []), R), []);
  assert.deepEqual(segmentEvents(new Float32Array(10 * R), R), []);
});
test('spans: merge and complement', () => {
  assert.deepEqual(mergeSpans([[3, 4], [0, 1], [0.9, 2]], 0), [[0, 2], [3, 4]]);
  assert.deepEqual(complement([[1, 2], [4, 5]], 6), [[0, 1], [2, 4], [5, 6]]);
});
test('frame loudness and the noise floor', () => {
  const x = new Float32Array(R).fill(0.5), f = frameRms(x, R);
  assert.equal(f.length, 50); assert.ok(Math.abs(f[0] - 0.5) < 1e-6); assert.equal(noiseFloor(new Float32Array(0)), 1e-5);
});
