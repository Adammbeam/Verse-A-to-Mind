import test from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, makeLoop, rmsDb } from '../void-live-deploy/lib/echo-dsp.js';
import { renderBed, renderBedStereo } from '../void-live-deploy/lib/echo-bed.js';
import { repetitionProminence, repeatTo } from './echo-metrics.mjs';

const R = 16000;
// a 10 s bed with slow changes everywhere: a bare loop of it repeats at 10 s, the granular bed does not
function bedOf(seconds, seed = 11) {
  const r = mulberry32(seed), x = new Float32Array(seconds * R); let lp = 0, lp2 = 0;
  for (let i = 0; i < x.length; i++) { lp = lp * 0.9 + (r() * 2 - 1) * 0.1; lp2 = lp2 * 0.995 + (r() * 2 - 1) * 0.005; x[i] = (lp * 2 + lp2 * 30) * (1 + 0.4 * Math.sin(2 * Math.PI * i / (R * 2.3))); }
  return x;
}
test('the same seed gives the same bed; another seed gives another', () => {
  const bed = bedOf(10), a = renderBed(bed, R, 5, 6), b = renderBed(bed, R, 5, 6), c = renderBed(bed, R, 6, 6);
  assert.deepEqual(a, b); let diff = 0; for (let i = 0; i < a.length; i += 101) diff += Math.abs(a[i] - c[i]); assert.ok(diff > 1);
});
test('the bed keeps the recording level within 3 dB', () => {
  const bed = bedOf(10), out = renderBed(bed, R, 3, 30); assert.ok(Math.abs(rmsDb(out) - rmsDb(bed)) < 3, rmsDb(out) + ' vs ' + rmsDb(bed));
});
test('the bed repeats less than the same recording as a plain loop', () => {
  const bed = bedOf(10), plain = repetitionProminence(repeatTo(makeLoop(bed, R).loop, R, 60), R).prom, grain = repetitionProminence(renderBed(bed, R, 9, 60), R).prom;
  assert.ok(grain < plain * 0.7, 'granular ' + grain.toFixed(3) + ' vs plain loop ' + plain.toFixed(3));
});
test('stereo is two different beds of the same length', () => {
  const [l, r] = renderBedStereo(bedOf(10), R, 2, 4); assert.equal(l.length, r.length); assert.notDeepEqual(l, r);
});
