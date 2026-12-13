import test from 'node:test';
import assert from 'node:assert/strict';
import { Governor, SCALES, isPhone } from '../void-live-deploy/lib/rom-workbench/governor.js';
import { PROGRAMS, ORDER, fragmentOf } from '../void-live-deploy/lib/rom-workbench/shaders.js';

const feed = (g, ms, n) => { const out = []; for (let i = 0; i < n; i++) { const r = g.push(ms); if (r) out.push(r); } return out; };

test('a phone that holds 60 frames a second never loses size', () => {
  const g = new Governor();
  assert.deepEqual(feed(g, 16.7, 600), []);
  assert.equal(g.scale, 4); assert.equal(g.lite, false);
});

test('a slow phone steps down 4x, 3x, 2x and then hands over to Real-Life Lite', () => {
  const g = new Governor();
  const seen = [];
  for (let i = 0; i < 400; i++) { const r = g.push(40); if (r) seen.push([r, g.scale]); }
  assert.deepEqual(seen, [['down', 3], ['down', 2], ['lite', 2]]);
  assert.deepEqual(SCALES, [4, 3, 2]);
  assert.equal(g.push(40), null);
});

test('one slow patch below the window average does not step down, and stalls and hidden tabs are ignored', () => {
  const g = new Governor();
  feed(g, 16.7, 25); feed(g, 60, 5); feed(g, 16.7, 100);
  assert.equal(g.scale, 4);
  feed(g, 5000, 50);
  assert.equal(g.scale, 4);
});

test('a phone starts at 3x', () => {
  assert.equal(new Governor({ start: 3 }).scale, 3);
  assert.equal(isPhone({ userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 6) Mobile' }, {}), true);
  assert.equal(isPhone({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' }, {}), false);
});

test('Real-Life is the photo pipeline and Real-Life Lite is its fallback in the same menu', () => {
  assert.equal(PROGRAMS['real-life'].pipeline, 'photo');
  assert.equal(PROGRAMS['real-life'].fallback, 'real-life-lite');
  assert.ok(ORDER.includes('real-life-lite'));
  assert.equal(fragmentOf('real-life'), null);
  assert.match(fragmentOf('real-life-lite'), /void main\(\)/);
});
