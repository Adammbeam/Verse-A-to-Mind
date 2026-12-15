import test from 'node:test';
import assert from 'node:assert/strict';
import { frameScore, runningTotals, knockedPins, PIN_LAYOUT, SPARE_CHALLENGES } from '../void-live-deploy/games/bowling/rules.js';

test('perfect game: 12 strikes = 300', () => {
  const rolls = Array(12).fill(10);
  assert.deepEqual(runningTotals(rolls), [30, 60, 90, 120, 150, 180, 210, 240, 270, 300]);
  assert.equal(frameScore(rolls, 0), 30);
  assert.equal(frameScore(rolls, 9), 300 - 270 + 0 || 30);
});

test('all spares: 5,5 repeating', () => {
  const rolls = [];
  for (let i = 0; i < 10; i++) rolls.push(5, 5);
  rolls.push(5);
  const totals = runningTotals(rolls);
  assert.equal(totals[9], 150);
});

test('open frames add pin totals', () => {
  const rolls = [3, 4, 2, 8, 10, 10, 10, 10, 10, 10, 10, 10];
  const totals = runningTotals(rolls);
  assert.equal(totals[0], 7);
  // frame 2 is a spare (2+8) and earns the next roll (10): 7 + 20 = 27
  assert.equal(totals[1], 27);
});

test('gutter game is 0', () => {
  const rolls = Array(20).fill(0);
  assert.equal(runningTotals(rolls)[9], 0);
});

test('knockedPins is deterministic and hits center', () => {
  const a = knockedPins(0.5, 0, PIN_LAYOUT);
  const b = knockedPins(0.5, 0, PIN_LAYOUT);
  assert.deepEqual(a, b);
  assert.ok(a.includes(1));
});

test('5 spare challenges with set layouts', () => {
  assert.equal(SPARE_CHALLENGES.length, 5);
  assert.deepEqual(SPARE_CHALLENGES[0].standing, [7, 10]);
});
