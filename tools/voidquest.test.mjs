import test from 'node:test';
import assert from 'node:assert/strict';
import { orbitalPosition, advanceAngle, consumeFuel, refuel, outOfFuel, gravityForce, laserHit, drawCard, EVENT_CARDS, fuelStationPositions, FUEL_CAPACITY } from '../void-live-deploy/lib/voidquest/orbital.js';

test('orbital position on unit circle', () => {
  const p = orbitalPosition(0, 10);
  assert.equal(p.x, 10);
  assert.equal(p.y, 0);
  const p2 = orbitalPosition(Math.PI / 2, 10);
  assert.ok(Math.abs(p2.x) < 1e-9);
  assert.ok(Math.abs(p2.y - 10) < 1e-9);
});

test('angle advances with speed and dt', () => {
  assert.equal(advanceAngle(0, 1, 0.5), 0.5);
});

test('fuel consume/refuel/clamp', () => {
  assert.equal(consumeFuel(50, 60), 0);
  assert.equal(consumeFuel(50, 10), 40);
  assert.equal(refuel(90, 20), 100);
  assert.equal(outOfFuel(0), true);
  assert.equal(outOfFuel(5), false);
  assert.equal(FUEL_CAPACITY, 100);
});

test('gravity force pulls toward well', () => {
  const f = gravityForce(10, 0, 0, 0, 100);
  assert.ok(f.fx < 0); // toward well (negative x)
  assert.ok(Math.abs(f.fy) < 1e-9);
});

test('laser hit detection', () => {
  assert.equal(laserHit(0, 0, 3, 4, 5), true);
  assert.equal(laserHit(0, 0, 100, 100, 5), false);
});

test('event cards drawn from deck', () => {
  const card = drawCard(() => 0);
  assert.equal(card, EVENT_CARDS[0]);
  assert.ok(EVENT_CARDS.length >= 4);
  const stations = fuelStationPositions([50, 100]);
  assert.equal(stations.length, 2);
  assert.equal(stations[0].x, 50);
});