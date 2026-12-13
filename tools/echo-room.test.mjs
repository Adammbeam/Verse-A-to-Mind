import test from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32 } from '../void-live-deploy/lib/echo-dsp.js';
import { buildRoom, resample, seedOf, errorText } from '../void-live-deploy/lib/echo-room.js';

const R = 16000;
function take(seconds, knocks = [3, 7]) {
  const r = mulberry32(3), x = new Float32Array(seconds * R); let lp = 0;
  for (let i = 0; i < x.length; i++) lp = lp * 0.95 + (r() * 2 - 1) * 0.005, x[i] = lp;
  for (const t of knocks) for (let i = t * R; i < (t + 0.4) * R; i++) x[i] += 0.6 * Math.sin(2 * Math.PI * 700 * i / R) * Math.exp(-(i - t * R) / 2400);
  return x;
}
test('a take becomes a room: a bed, the knocks as objects, a fixed seed', () => {
  const x = take(10), a = buildRoom(x, R, 14.5), b = buildRoom(x, R, 14.5);
  assert.ok(a.seconds >= 3 && a.objects.length === 2 && a.hour === 14.5); assert.equal(a.seed, b.seed); assert.equal(a.seed, seedOf(x));
});
test('resample keeps the length in seconds', () => { assert.equal(resample(take(10), R, 8000).length, 80000); assert.equal(resample(take(2), R, R).length, 2 * R); });
test('every failure has words', () => {
  for (const c of ['unsupported', 'blocked', 'nomic', 'failed', 'short', 'busy']) assert.ok(errorText({ code: c }).length > 8);
  assert.equal(errorText({ code: 'blocked' }), 'Mic blocked.');
  assert.throws(() => buildRoom(take(3, []), R), (e) => e.code === 'short');
});
test('talking is cut out of the bed and is never an object; with no bed left the room is marked', () => {
  const x = take(10), a = buildRoom(x, R, 12, [[2.8, 3.8]]); assert.equal(a.objects.length, 1); assert.equal(a.voices, false); assert.ok(a.spans.every(([s, e]) => e <= 2.8 || s >= 3.8));
  const b = buildRoom(x, R, 12, [[0, 9.5]]); assert.equal(b.voices, true); assert.ok(b.seconds >= 3);
});
