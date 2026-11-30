import test from 'node:test';
import assert from 'node:assert/strict';
import { surfaceRecord, parseSurface, clampToBounds, reflectOffRail, zoneFor, yardLineFor, isSettled, settleThing } from '../void-live-deploy/lib/field-surface.js';

test('surfaceRecord: valid felt and field', () => {
  const felt = surfaceRecord({ kind: 'felt', bounds: { x: 0, y: 0, w: 512, h: 384 }, rails: [{ x1: 0, y1: 0, x2: 512, y2: 0 }], zones: { base: { x: 0, y: 0, w: 512, h: 384 }, yardLine: 240, pocket: { x: 256, y: 192, r: 20 } } });
  assert.ok(felt);
  assert.equal(felt.kind, 'felt');
  assert.equal(felt.bounds.w, 512);
  assert.equal(felt.rails.length, 1);
  assert.equal(felt.zones.yardLine, 240);
  const field = surfaceRecord({ kind: 'field', bounds: { x: 10, y: 20, w: 100, h: 200 } });
  assert.ok(field);
  assert.equal(field.kind, 'field');
});

test('surfaceRecord: invalid inputs return null', () => {
  assert.equal(surfaceRecord({ kind: 'water', bounds: { x: 0, y: 0, w: 10, h: 10 } }), null);
  assert.equal(surfaceRecord({ kind: 'felt', bounds: { x: 0, y: 0, w: 0, h: 10 } }), null);
  assert.equal(surfaceRecord({ kind: 'felt', bounds: null }), null);
  assert.equal(surfaceRecord({}), null);
});

test('parseSurface: round-trips valid, rejects invalid', () => {
  const rec = surfaceRecord({ kind: 'felt', bounds: { x: 0, y: 0, w: 100, h: 100 } });
  const parsed = parseSurface(JSON.stringify(rec));
  assert.deepEqual(parsed, rec);
  assert.equal(parseSurface('null'), null);
  assert.equal(parseSurface('{bad json'), null);
  assert.equal(parseSurface(JSON.stringify({ v: 0, kind: 'felt', bounds: { x: 0, y: 0, w: 10, h: 10 } })), null);
});

test('clampToBounds: clamps to bounds', () => {
  const b = { x: 10, y: 20, w: 100, h: 200 };
  assert.deepEqual(clampToBounds({ x: 5, y: 10 }, b), { x: 10, y: 20 });
  assert.deepEqual(clampToBounds({ x: 200, y: 300 }, b), { x: 110, y: 220 });
  assert.deepEqual(clampToBounds({ x: 50, y: 100 }, b), { x: 50, y: 100 });
});

test('reflectOffRail: reflects velocity', () => {
  const r = reflectOffRail(1, 0, { x1: 0, y1: 0, x2: 0, y2: 10 });
  assert.ok(Math.abs(r.vx + 1) < 0.01, 'vx flipped');
  assert.ok(Math.abs(r.vy) < 0.01, 'vy unchanged');
});

test('zoneFor: maps point to zone', () => {
  const s = surfaceRecord({ kind: 'field', bounds: { x: 0, y: 0, w: 100, h: 100 }, zones: { base: { x: 0, y: 0, w: 50, h: 50 }, pocket: { x: 75, y: 75, r: 10 } } });
  assert.equal(zoneFor(s, { x: 25, y: 25 }), 'base');
  assert.equal(zoneFor(s, { x: 75, y: 75 }), 'pocket');
  assert.equal(zoneFor(s, { x: 90, y: 90 }), null);
  assert.equal(zoneFor(null, { x: 0, y: 0 }), null);
});

test('yardLineFor: returns yard line', () => {
  const s = surfaceRecord({ kind: 'field', bounds: { x: 0, y: 0, w: 100, h: 100 }, zones: { yardLine: 50 } });
  assert.equal(yardLineFor(s, { x: 0, y: 0 }), 50);
  assert.equal(yardLineFor(null, { x: 0, y: 0 }), null);
});

test('isSettled: detects settle state', () => {
  const s = surfaceRecord({ kind: 'felt', bounds: { x: 0, y: 0, w: 100, h: 100 }, zones: { base: { x: 0, y: 0, w: 100, h: 100 } } });
  assert.equal(isSettled(s, { x: 50, y: 50 }, { vx: 0, vy: 0 }), true);
  assert.equal(isSettled(s, { x: 50, y: 50 }, { vx: 5, vy: 0 }), false);
  assert.equal(isSettled(s, { x: 200, y: 50 }, { vx: 0, vy: 0 }), false);
});

test('settleThing: writes zone fields', () => {
  const s = surfaceRecord({ kind: 'felt', bounds: { x: 0, y: 0, w: 100, h: 100 }, zones: { base: { x: 0, y: 0, w: 100, h: 100 }, yardLine: 50 } });
  const thing = { id: 'card-1', kind: 'card', x: 0, y: 0 };
  const settled = settleThing(s, thing, { x: 42, y: 37 });
  assert.equal(settled.id, 'card-1');
  assert.equal(settled.x, 42);
  assert.equal(settled.y, 37);
  assert.equal(settled.base, 'base');
  assert.equal(settled.yardLine, 50);
  assert.deepEqual(settled.roll, { x: 42, y: 37 });
});