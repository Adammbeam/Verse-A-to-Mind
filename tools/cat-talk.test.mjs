import test from 'node:test';
import assert from 'node:assert/strict';
import { humanToCat, safeSound } from '../void-live-deploy/lib/cat-talk.js';

test('food -> demand', () => {
  assert.equal(humanToCat('food').sound, 'demand');
  assert.equal(humanToCat('I want food').sound, 'demand');
});
test('good kitty -> purr with slow blink', () => {
  const r = humanToCat('good kitty');
  assert.equal(r.sound, 'purr');
  assert.equal(r.slowBlink, true);
});
test('come here -> greeting rising', () => {
  const r = humanToCat('come here');
  assert.equal(r.sound, 'greeting');
  assert.equal(r.contour, 'rising');
});
test('safeSound never hiss', () => {
  assert.notEqual(safeSound('hiss'), 'hiss');
  assert.notEqual(safeSound('distress'), 'distress');
  assert.equal(safeSound('purr'), 'purr');
});
test('deterministic', () => {
  assert.deepEqual(humanToCat('food'), humanToCat('food'));
});
