import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeThrow, stepToss, hasSettled, settleOnSurface, isGone } from '../void-live-deploy/lib/surface-toss.js';
import { surfaceRecord } from '../void-live-deploy/lib/field-surface.js';

test('normalizeThrow: zero velocity is not thrown', () => {
  const r = normalizeThrow(0, 0);
  assert.equal(r.thrown, false);
  assert.equal(r.speed, 0);
});

test('normalizeThrow: real velocity is thrown', () => {
  const r = normalizeThrow(3, 4);
  assert.equal(r.thrown, true);
  assert.equal(r.speed, 5);
});

test('stepToss: moves position by velocity', () => {
  const s = { x: 10, y: 10, vx: 2, vy: 0 };
  const next = stepToss(s, 10, null);
  assert.ok(next.x > s.x);
  assert.ok(next.vx < s.vx || next.vx === s.vx * Math.pow(0.995, 10));
});

test('stepToss: gravity increases vy', () => {
  const s = { x: 10, y: 10, vx: 0, vy: 0 };
  const next = stepToss(s, 100, null);
  assert.ok(next.vy > 0);
});

test('stepToss: clamps to bounds', () => {
  const surf = surfaceRecord({ kind: 'felt', bounds: { x: 0, y: 0, w: 100, h: 100 } });
  const s = { x: 95, y: 50, vx: 10, vy: 0 };
  const next = stepToss(s, 10, surf);
  assert.ok(next.x <= 100);
});

test('hasSettled: low speed inside zone', () => {
  const surf = surfaceRecord({ kind: 'felt', bounds: { x: 0, y: 0, w: 100, h: 100 }, zones: { base: { x: 0, y: 0, w: 100, h: 100 } } });
  assert.equal(hasSettled({ x: 50, y: 50, vx: 0, vy: 0 }, surf), true);
  assert.equal(hasSettled({ x: 50, y: 50, vx: 5, vy: 0 }, surf), false);
});

test('settleOnSurface: writes zone fields', () => {
  const surf = surfaceRecord({ kind: 'felt', bounds: { x: 0, y: 0, w: 100, h: 100 }, zones: { base: { x: 0, y: 0, w: 100, h: 100 }, yardLine: 50 } });
  const thing = { id: 'die-1', kind: 'die', x: 0, y: 0 };
  const settled = settleOnSurface(surf, thing, { x: 42, y: 37 });
  assert.equal(settled.id, 'die-1');
  assert.equal(settled.base, 'base');
  assert.equal(settled.yardLine, 50);
});

test('isGone: detects off-screen', () => {
  const surf = surfaceRecord({ kind: 'felt', bounds: { x: 0, y: 0, w: 100, h: 100 } });
  assert.equal(isGone({ x: 200, y: 50, w: 40, h: 40 }, surf), true);
  assert.equal(isGone({ x: 50, y: 50, w: 40, h: 40 }, surf), false);
});