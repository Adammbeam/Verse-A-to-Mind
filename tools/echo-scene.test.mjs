import test from 'node:test';
import assert from 'node:assert/strict';
import { place, toPixel, fromPixel, nearest, walk, ROOM } from '../void-live-deploy/lib/echo-scene.js';
test('the same seed puts the sounds in the same places, inside the room, apart from each other', () => {
  const a = place(42, 6), b = place(42, 6); assert.deepEqual(a, b); assert.notDeepEqual(a, place(43, 6));
  for (const p of a) { assert.ok(Math.abs(p.x) <= ROOM.w / 2 && p.z >= 0.7 && p.z <= ROOM.d); }
  let min = 99; for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) min = Math.min(min, Math.hypot(a[i].x - a[j].x, a[i].z - a[j].z)); assert.ok(min >= 0.5, 'closest pair ' + min);
});
test('pixels and spots convert both ways, and tapping near a sound finds it', () => {
  const p = { x: 1.2, z: 2 }, q = toPixel(p, 720, 480), back = fromPixel(q.x, q.y, 720, 480); assert.ok(Math.abs(back.x - p.x) < 0.02 && Math.abs(back.z - p.z) < 0.02);
  assert.equal(nearest([{ x: -2, z: 1 }, p], q.x + 10, q.y - 8, 720, 480), 1); assert.equal(nearest([p], 5, 5, 720, 480), -1);
});
test('walking stays inside the room', () => { assert.deepEqual(walk({ x: 2.9, z: 3.9 }, 1, 1), { x: 3, z: 4 }); assert.deepEqual(walk({ x: -2.9, z: 0.1 }, -1, -1), { x: -3, z: 0 }); });
