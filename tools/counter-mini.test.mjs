// The counter miniature (skills/mini/counter.js): wheelDigits pads to four and rolls one way like the real mechanism.
// Cheap deterministic guard for the browser flake (flake:3d-counter-make-a-counter-puts-a-c).
import test from 'node:test';
import assert from 'node:assert/strict';
import build, { wheelDigits } from '../void-live-deploy/skills/mini/counter.js';

test('counter mini: wheelDigits pads to four (1234, 0007, 0012, 3456)', () => {
  assert.deepEqual(wheelDigits(1234), [1, 2, 3, 4], '1234');
  assert.deepEqual(wheelDigits(7), [0, 0, 0, 7], '7 -> 0007');
  assert.deepEqual(wheelDigits(-12), [0, 0, 1, 2], '-12 -> 0012 (abs)');
  assert.deepEqual(wheelDigits(123456), [3, 4, 5, 6], '123456 -> last four 3456');
});

test('counter mini: exports build function', () => {
  assert.equal(typeof build, 'function', 'default export should be build function');
  assert.equal(typeof wheelDigits, 'function', 'wheelDigits should be exported');
});
