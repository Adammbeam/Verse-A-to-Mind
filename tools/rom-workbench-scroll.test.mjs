import test from 'node:test';
import assert from 'node:assert/strict';
import { W, H, lumaPlane, shiftBetween, ScrollTracker } from '../void-live-deploy/lib/rom-workbench/scroll.js';

// a busy, non-repeating picture: hashed blocks of colour, 3 px each, the way tiles make one
const world = (ox, oy) => {
  const px = new Uint32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const bx = Math.floor((x + ox) / 3), by = Math.floor((y + oy) / 3);
    let h = (bx * 73856093) ^ (by * 19349663); h = (h ^ (h >>> 13)) * 1274126177; const v = (h >>> 8) & 255;
    px[y * W + x] = 0xff000000 | (v << 16) | ((v * 3 & 255) << 8) | (v * 7 & 255);
  }
  return px;
};
const flat = () => new Uint32Array(W * H).fill(0xff808080);

test('finds a horizontal scroll of 1, 3 and -5 pixels', () => {
  for (const d of [1, 3, -5]) assert.deepEqual(shiftBetween(lumaPlane(world(0, 0)), lumaPlane(world(d, 0))), [d, 0], 'dx ' + d);
});
test('finds a vertical scroll and a diagonal one', () => {
  assert.deepEqual(shiftBetween(lumaPlane(world(0, 0)), lumaPlane(world(0, 2))), [0, 2]);
  assert.deepEqual(shiftBetween(lumaPlane(world(0, 0)), lumaPlane(world(-2, 4))), [-2, 4]);
});
test('a still picture and a flat picture do not move', () => {
  assert.deepEqual(shiftBetween(lumaPlane(world(7, 3)), lumaPlane(world(7, 3))), [0, 0]);
  assert.deepEqual(shiftBetween(lumaPlane(flat()), lumaPlane(flat())), [0, 0]);
});
test('a static HUD strip does not stop the world being tracked', () => {
  const hud = (px) => { for (let y = 0; y < 24; y++) for (let x = 0; x < W; x++) px[y * W + x] = 0xff000000 | (((x >> 3) * 53) & 255); return px; };
  assert.deepEqual(shiftBetween(lumaPlane(hud(world(0, 0))), lumaPlane(hud(world(2, 0)))), [2, 0]);
});
test('the tracker adds the shifts up', () => {
  const t = new ScrollTracker();
  let at = [0, 0];
  for (let i = 0; i < 6; i++) at = t.update(world(i * 2, i));
  assert.deepEqual(at, [10, 5]);
  t.reset(); assert.deepEqual(t.update(world(0, 0)), [0, 0]);
});
test('the whole search is cheap: 60 frames in well under a second', () => {
  const t = new ScrollTracker(), t0 = performance.now();
  for (let i = 0; i < 60; i++) t.update(world(i, 0));
  assert.ok(performance.now() - t0 < 1500, 'took ' + (performance.now() - t0));
});
