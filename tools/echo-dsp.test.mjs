import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { mulberry32, xfade, makeLoop, seamReport, buildBed, bedSpans, EchoError } from '../void-live-deploy/lib/echo-dsp.js';
import { segmentEvents } from '../void-live-deploy/lib/audio-segment.js';
import { HERE } from './echo-audio-util.mjs';

const R = 16000;
function noise(seconds, seed = 7, ramp = false) {
  const r = mulberry32(seed), x = new Float32Array(seconds * R); let lp = 0;
  for (let i = 0; i < x.length; i++) { lp = lp * 0.95 + (r() * 2 - 1) * 0.05; x[i] = lp * 3 * (1 + 0.3 * Math.sin(2 * Math.PI * i / (R * 3.7))) * (ramp ? 0.3 + 1.4 * i / x.length : 1); }
  return x;
}
test('mulberry32 is deterministic and fixed', () => {
  const a = mulberry32(20261213), b = mulberry32(20261213);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
  assert.equal(mulberry32(1)().toFixed(6), '0.627074');
});
test('equal-power crossfade keeps power: cos^2 + sin^2 = 1 at every point', () => {
  const n = 1000, one = new Float32Array(n).fill(1), zero = new Float32Array(n), a = xfade(one, zero, n), b = xfade(zero, one, n);
  for (let i = 0; i < n; i += 97) assert.ok(Math.abs(a[i] * a[i] + b[i] * b[i] - 1) < 1e-6);
});
test('control: a plain loop of a clip with a level ramp FAILS the seam check; the crossfaded loop passes', () => {
  const bad = seamReport(noise(10, 7, true), 1600); assert.equal(bad.envOk, false);
  const good = makeLoop(noise(10), R), rep = seamReport(good.loop, 1600);
  assert.equal(rep.stepOk, true); assert.equal(rep.envOk, true);
  const again = makeLoop(noise(10), R); assert.equal(again.start, good.start); assert.equal(again.loop[1000], good.loop[1000]);
});
test('the bed leaves out the events and is still continuous', () => {
  const x = noise(10).map((v) => v * 0.1); for (const t of [2, 6]) for (let i = t * R; i < (t + 0.6) * R; i++) x[i] += 0.8 * Math.sin(2 * Math.PI * 900 * i / R);
  const ev = segmentEvents(x, R), { bed, seconds, spans } = buildBed(x, R, ev);
  assert.equal(ev.length, 2); assert.ok(seconds >= 3 && seconds < 10);
  let peak = 0; for (const v of bed) peak = Math.max(peak, Math.abs(v)); assert.ok(peak < 0.7, 'no burst left in the bed: peak ' + peak);
  assert.ok(spans.length >= 2);
});
test('too short and too busy are named errors', () => {
  assert.throws(() => buildBed(new Float32Array(3 * R), R, []), (e) => e instanceof EchoError && e.code === 'short');
  assert.throws(() => buildBed(noise(10), R, [{ t0: 0, t1: 9 }]), (e) => e instanceof EchoError && e.code === 'busy');
  assert.deepEqual(bedSpans(10, [{ t0: 4, t1: 5 }]), [[0, 3.92], [5.25, 10]]);
});
test('no Math.random in any lib/echo-*.js', () => {
  const dir = path.join(HERE, '..', 'void-live-deploy', 'lib');
  for (const f of fs.readdirSync(dir).filter((n) => /^echo-.*\.js$/.test(n))) assert.ok(!/Math\.random/.test(fs.readFileSync(path.join(dir, f), 'utf8')), f);
});
