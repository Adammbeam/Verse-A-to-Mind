import test from 'node:test';
import assert from 'node:assert/strict';
import { pack, unpack, canSave, FREE_ROOMS } from '../void-live-deploy/lib/echo-store.js';
const room = () => ({ rate: 48000, seconds: 3, seed: 7, hour: 9.5, voice: [[1, 2]], voices: false, spans: [[0, 3]], bed: Float32Array.from([0, 0.5, -0.5, 1, -1]), things: [{ t0: 1, t1: 1.5, peak: 0.4, label: 'Cat', x: 1.2, z: 2, clip: Float32Array.from([0.25, -0.25]) }, { t0: 2, t1: 2.2, peak: 0.1, x: 0, z: 1, clip: new Float32Array(2) }] });
test('a room packs to whole numbers and unpacks to the same room (to 1/32767)', () => {
  const p = pack(room(), 'a', 5), u = unpack(p); assert.ok(p.bed instanceof Int16Array); assert.equal(p.saved, 5);
  for (let i = 0; i < 5; i++) assert.ok(Math.abs(u.bed[i] - room().bed[i]) < 1e-4);
  assert.equal(u.things[0].label, 'Cat'); assert.equal(u.things[1].label, null); assert.equal(u.seed, 7); assert.deepEqual(u.voice, [[1, 2]]);
});
test('the free plan keeps one room; a paid one keeps any number', () => { assert.equal(FREE_ROOMS, 1); assert.equal(canSave(0, false), true); assert.equal(canSave(1, false), false); assert.equal(canSave(40, true), true); });
