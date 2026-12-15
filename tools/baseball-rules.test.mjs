import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceRunners, hitQuality, PITCHES, DIFFICULTY } from '../void-live-deploy/games/baseball/rules.js';

test('advanceRunners single with empty bases', () => {
  const r = advanceRunners([false, false, false], 1);
  assert.deepEqual(r.bases, [true, false, false]);
  assert.equal(r.runs, 0);
});

test('advanceRunners single scores runner from third', () => {
  const r = advanceRunners([false, false, true], 1);
  assert.equal(r.runs, 1);
  assert.deepEqual(r.bases, [true, false, false]);
});

test('advanceRunners home run clears bases', () => {
  const r = advanceRunners([true, true, true], 4);
  assert.equal(r.runs, 4);
  assert.deepEqual(r.bases, [false, false, false]);
});

test('advanceRunners double moves runner from first to third', () => {
  const r = advanceRunners([true, false, false], 2);
  assert.deepEqual(r.bases, [false, true, true]);
  assert.equal(r.runs, 0);
});

test('hitQuality: perfect timing is a home run, out of zone is a miss', () => {
  const zone = [0.5, 0.8];
  assert.equal(hitQuality(0.65, zone, 0.075), 4);
  assert.equal(hitQuality(0.3, zone, 0.075), 0);
  assert.equal(hitQuality(0.9, zone, 0.075), 0);
  assert.ok(hitQuality(0.6, zone, 0.075) >= 1);
});

test('three pitch types and three difficulties exist', () => {
  assert.deepEqual(Object.keys(PITCHES), ['fastball', 'curve', 'change']);
  assert.deepEqual(Object.keys(DIFFICULTY), ['easy', 'normal', 'hard']);
  assert.ok(DIFFICULTY.hard.hitWindow < DIFFICULTY.easy.hitWindow);
});
